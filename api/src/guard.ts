// The price guard for a buy: what Jupiter will give you, valued at CoinGecko's price,
// against what you pay, also valued at CoinGecko's price.

export const SOL = "So11111111111111111111111111111111111111112";
export const JUP = "https://lite-api.jup.ag/swap/v1";

export interface GuardResult {
  ok: boolean;
  reason: string;
  sol: number;
  inUsd: number;
  outTokens: number;
  outUsd: number;
  deviationPct: number;
  maxDeviationPct: number;
  floorUsd: number;
  minOutTokens: number;
  minOutUsd: number;
  slippageBps: number;
  priceImpactPct: number;
  route: string[];
  prices: { sol: number; token: number };
  quote: any;
}

export interface GuardInput {
  mint: string;
  decimals: number;
  sol: number;
  solPriceUsd: number;
  tokenPriceUsd: number;
  maxDeviationPct: number;
}

export async function quote(mint: string, lamports: bigint, slippageBps: number, f: typeof fetch = fetch) {
  const url = `${JUP}/quote?inputMint=${SOL}&outputMint=${mint}&amount=${lamports}&slippageBps=${slippageBps}&restrictIntermediateTokens=true`;
  const res = await f(url);
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || body.error || !body.outAmount) throw new GuardError(`No Jupiter route: ${body.error ?? body.errorCode ?? res.status}`);
  return body;
}

export class GuardError extends Error {}

export async function guardBuy(g: GuardInput, f: typeof fetch = fetch): Promise<GuardResult> {
  if (!(g.sol > 0) || g.sol > 100) throw new GuardError("Amount must be between 0 and 100 SOL");
  if (!(g.tokenPriceUsd > 0)) throw new GuardError("CoinGecko has no price for this token, so Litmus can't guard the trade");
  const lamports = BigInt(Math.round(g.sol * 1e9));
  const inUsd = g.sol * g.solPriceUsd;
  const floorUsd = inUsd * (1 - g.maxDeviationPct / 100);
  const value = (raw: string | number) => (Number(raw) / 10 ** g.decimals) * g.tokenPriceUsd;
  const base = (q: any, slippageBps: number) => {
    const outUsd = value(q.outAmount);
    return {
      sol: g.sol,
      inUsd,
      outTokens: Number(q.outAmount) / 10 ** g.decimals,
      outUsd,
      deviationPct: ((inUsd - outUsd) / inUsd) * 100,
      maxDeviationPct: g.maxDeviationPct,
      floorUsd,
      minOutTokens: Number(q.otherAmountThreshold) / 10 ** g.decimals,
      minOutUsd: value(q.otherAmountThreshold),
      slippageBps,
      priceImpactPct: Number(q.priceImpactPct ?? 0) * 100,
      route: [...new Set<string>((q.routePlan ?? []).map((r: any) => r.swapInfo?.label).filter(Boolean))],
      prices: { sol: g.solPriceUsd, token: g.tokenPriceUsd },
      quote: q,
    };
  };

  const q1 = await quote(g.mint, lamports, 50, f);
  const first = base(q1, 50);
  if (first.outUsd < floorUsd) {
    return {
      ...first,
      ok: false,
      reason: `The best route gives you ${first.deviationPct.toFixed(2)}% less than CoinGecko's price, beyond your ${g.maxDeviationPct}% limit. Litmus won't build this trade.`,
    };
  }
  // The tightest slippage that keeps the onchain minimum at or above the CoinGecko floor.
  const slippageBps = Math.max(1, Math.min(300, Math.floor(((first.outUsd - floorUsd) / first.outUsd) * 10_000)));
  const q2 = await quote(g.mint, lamports, slippageBps, f);
  const second = base(q2, slippageBps);
  const ok = second.minOutUsd >= floorUsd * 0.9999;
  return {
    ...second,
    ok,
    reason: ok
      ? `You get at least ${second.minOutTokens.toPrecision(6)} tokens or the trade fails onchain.`
      : "The route moved while Litmus was checking it. Try again.",
  };
}

/** Re-checks a quote at signing time against fresh CoinGecko prices. */
export function recheck(q: any, decimals: number, solPriceUsd: number, tokenPriceUsd: number, maxDeviationPct: number) {
  const inUsd = (Number(q.inAmount) / 1e9) * solPriceUsd;
  const minOutUsd = (Number(q.otherAmountThreshold) / 10 ** decimals) * tokenPriceUsd;
  const floorUsd = inUsd * (1 - maxDeviationPct / 100);
  return { ok: minOutUsd >= floorUsd * 0.995, inUsd, minOutUsd, floorUsd };
}
