// Litmus API: holds the CoinGecko and RPC keys so the Android app ships with none.
import { buildReport, type Lookalike } from "./checks.ts";
import { GuardError, JUP, SOL, guardBuy, recheck } from "./guard.ts";
import { fromBase64, verifySignIn } from "./siws.ts";

export interface Env {
  COINGECKO_API_KEY: string;
  COINGECKO_PLAN?: string; // demo | pro
  HELIUS_API_KEY?: string;
  MAX_DEVIATION_PCT?: string;
}

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ATTRIBUTION = { text: "Data from CoinGecko", url: "https://www.coingecko.com/en/api" };

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function json(body: unknown, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    },
  });
}

async function cg(env: Env, path: string): Promise<any> {
  const pro = env.COINGECKO_PLAN === "pro";
  const base = pro ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const res = await fetch(`${base}${path}`, {
    headers: { accept: "application/json", [pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: env.COINGECKO_API_KEY },
  });
  if (res.status === 404) return null;
  if (res.status === 429) throw new HttpError(503, "CoinGecko is rate limiting us. Try again in a minute.");
  if (!res.ok) throw new HttpError(502, `CoinGecko answered ${res.status}`);
  return res.json();
}

function rpc(env: Env) {
  return env.HELIUS_API_KEY ? `https://mainnet.helius-rpc.com/?api-key=${env.HELIUS_API_KEY}` : "https://api.mainnet-beta.solana.com";
}

async function report(env: Env, mint: string) {
  const net = "/onchain/networks/solana/tokens";
  const [token, info, pools] = await Promise.all([
    cg(env, `${net}/${mint}`),
    cg(env, `${net}/${mint}/info`),
    cg(env, `${net}/${mint}/pools?sort=h24_volume_usd_liquidity_desc`),
  ]);
  if (!token?.data) {
    // A DEX Screener or GeckoTerminal QR holds a pool address: report on its base token.
    const pool = await cg(env, `/onchain/networks/solana/pools/${mint}`);
    const base = String(pool?.data?.relationships?.base_token?.data?.id ?? "").replace(/^solana_/, "");
    if (base && base !== mint && ADDRESS.test(base)) return { ...(await report(env, base)), resolvedFrom: { pool: mint, name: pool.data.attributes?.name ?? null } };
    throw new HttpError(404, "CoinGecko has no Solana token or pool at this address.");
  }
  // Unlisted token: look for a listed one with the same symbol (a copycat check).
  let lookalikes: Lookalike[] = [];
  const a = token.data.attributes ?? {};
  if (!a.coingecko_coin_id && a.symbol) {
    const found = await cg(env, `/onchain/search/pools?query=${encodeURIComponent(String(a.symbol).slice(0, 20))}&network=solana&include=base_token`).catch(() => null);
    lookalikes = (found?.included ?? [])
      .filter((x: any) => x.type === "token")
      .map((x: any) => ({ address: x.attributes.address, name: x.attributes.name, symbol: x.attributes.symbol, coingeckoId: x.attributes.coingecko_coin_id ?? null }));
  }
  return buildReport(token.data, info?.data, pools?.data ?? [], Date.now(), lookalikes);
}

// Seeker Genesis Token: a Token-2022 NFT whose group is this mint.
const SGT_GROUP = "GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

async function rpcCall(env: Env, method: string, params: unknown[]) {
  const r: any = await fetch(rpc(env), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((x) => x.json());
  if (r.error) throw new HttpError(502, `RPC: ${r.error.message}`);
  return r.result;
}

async function seeker(env: Env, wallet: string) {
  const owned = await rpcCall(env, "getTokenAccountsByOwner", [wallet, { programId: TOKEN_2022 }, { encoding: "jsonParsed" }]);
  const mints: string[] = (owned?.value ?? [])
    .map((a: any) => a.account?.data?.parsed?.info)
    .filter((i: any) => i?.tokenAmount?.amount === "1" && i?.tokenAmount?.decimals === 0)
    .map((i: any) => i.mint)
    .slice(0, 100);
  if (!mints.length) return { seeker: false, mint: null };
  const accs = await rpcCall(env, "getMultipleAccounts", [mints, { encoding: "jsonParsed" }]);
  const i = (accs?.value ?? []).findIndex((a: any) =>
    (a?.data?.parsed?.info?.extensions ?? []).some((e: any) => e.extension === "tokenGroupMember" && e.state?.group === SGT_GROUP),
  );
  return { seeker: i >= 0, mint: i >= 0 ? mints[i] : null };
}

// The app's Connection talks to this, so the RPC key stays here. Reads only.
const RPC_METHODS = new Set(["getBalance", "getLatestBlockhash", "getSignatureStatuses", "getAccountInfo", "getTokenAccountsByOwner", "getTokenAccountBalance", "getVersion", "getGenesisHash", "getSlot", "getBlockHeight", "getMinimumBalanceForRentExemption", "getMultipleAccounts", "getEpochInfo"]);
async function rpcProxy(env: Env, req: Request) {
  const body: any = await req.json().catch(() => null);
  const calls = Array.isArray(body) ? body : [body];
  if (!calls.length || calls.length > 10 || calls.some((c) => !c || !RPC_METHODS.has(c.method))) throw new HttpError(400, "RPC method not allowed");
  const res = await fetch(rpc(env), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return new Response(res.body, { status: res.status, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });
}

async function search(env: Env, q: string) {
  const body = await cg(env, `/onchain/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token`);
  const tokens = new Map<string, any>();
  for (const t of body?.included ?? []) if (t.type === "token") tokens.set(t.id, t.attributes);
  const seen = new Map<string, any>();
  for (const p of body?.data ?? []) {
    const id = p.relationships?.base_token?.data?.id;
    const t = tokens.get(id);
    if (!t || seen.has(t.address)) continue;
    seen.set(t.address, {
      address: t.address,
      name: t.name,
      symbol: t.symbol,
      image: t.image_url && t.image_url !== "missing.png" ? t.image_url : null,
      liquidityUsd: Number(p.attributes?.reserve_in_usd ?? 0),
      priceUsd: Number(p.attributes?.base_token_price_usd ?? 0),
    });
  }
  return { results: [...seen.values()].slice(0, 8), attribution: ATTRIBUTION };
}

async function prices(env: Env, mint: string) {
  const body = await cg(env, `/onchain/networks/solana/tokens/multi/${SOL},${mint}`);
  const by = new Map<string, any>((body?.data ?? []).map((d: any) => [d.attributes.address, d.attributes]));
  const s = by.get(SOL), t = by.get(mint);
  if (!s || !t) throw new HttpError(404, "CoinGecko has no price for this token.");
  return { solPriceUsd: Number(s.price_usd), tokenPriceUsd: Number(t.price_usd), decimals: Number(t.decimals), symbol: t.symbol as string };
}

async function swap(env: Env, body: any, maxDev: number) {
  const q = body?.quote;
  const wallet = String(body?.wallet ?? "");
  if (!ADDRESS.test(wallet)) throw new HttpError(400, "Bad wallet address");
  if (!q || q.inputMint !== SOL || !ADDRESS.test(q.outputMint)) throw new HttpError(400, "Bad quote");
  // The guard runs again at signing time, against fresh CoinGecko prices.
  const p = await prices(env, q.outputMint);
  const again = recheck(q, p.decimals, p.solPriceUsd, p.tokenPriceUsd, maxDev);
  if (!again.ok) throw new HttpError(409, "The price moved past your limit since the quote. Get a new quote.");

  const res = await fetch(`${JUP}/swap`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      quoteResponse: q,
      userPublicKey: wallet,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 300_000, priorityLevel: "high" } },
    }),
  });
  const out: any = await res.json().catch(() => ({}));
  if (!res.ok || !out.swapTransaction) throw new HttpError(502, `Jupiter could not build the swap: ${out.error ?? res.status}`);

  // Simulate before the wallet ever sees it.
  let simulation: { ok: boolean; error: string | null; units: number | null } = { ok: false, error: "not simulated", units: null };
  try {
    const sim: any = await fetch(rpc(env), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "simulateTransaction",
        params: [out.swapTransaction, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "processed" }],
      }),
    }).then((r) => r.json());
    const v = sim?.result?.value;
    const err = v?.err ? JSON.stringify(v.err) : sim?.error?.message ?? null;
    const text = `${err} ${(v?.logs ?? []).join(" ")}`;
    const plain = !err ? null : /AccountNotFound|InvalidAccountForFee/.test(text) ? "This wallet has no SOL yet" : /InsufficientFunds|insufficient lamports|"Custom":1\b/.test(text) ? "Not enough SOL in this wallet" : err;
    simulation = { ok: !!v && !v.err, error: plain, units: v?.unitsConsumed ?? null };
  } catch (e) {
    simulation = { ok: false, error: String(e), units: null };
  }
  return { transaction: out.swapTransaction, lastValidBlockHeight: out.lastValidBlockHeight, simulation, recheck: again };
}

async function handle(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  const maxDev = Number(env.MAX_DEVIATION_PCT ?? 3);
  if (req.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET,POST" } });

  if (url.pathname === "/" || url.pathname === "/v1") {
    return json({ name: "Litmus API", endpoints: ["/v1/report/:mint", "/v1/search?q=", "/v1/quote?mint=&sol=", "POST /v1/swap", "/v1/seeker/:wallet", "POST /v1/verify", "POST /v1/rpc"], attribution: ATTRIBUTION });
  }

  // Short edge cache for reads, to stay well inside the CoinGecko rate limit.
  const cacheable = req.method === "GET" && (url.pathname.startsWith("/v1/report/") || url.pathname === "/v1/search");
  const cache = (caches as any).default as Cache;
  if (cacheable) {
    const hit = await cache.match(req);
    if (hit) return hit;
  }

  let res: Response;
  const m = url.pathname.match(/^\/v1\/report\/([^/]+)$/);
  if (m) {
    if (!ADDRESS.test(m[1])) throw new HttpError(400, "That is not a Solana address.");
    res = json(await report(env, m[1]), 200, 60);
  } else if (url.pathname === "/v1/search") {
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 40);
    if (q.length < 2) throw new HttpError(400, "Type at least two letters.");
    res = json(await search(env, q), 200, 60);
  } else if (url.pathname === "/v1/quote") {
    const mint = url.searchParams.get("mint") ?? "";
    const sol = Number(url.searchParams.get("sol"));
    const max = Math.min(10, Math.max(0.5, Number(url.searchParams.get("max") ?? maxDev)));
    if (!ADDRESS.test(mint) || mint === SOL) throw new HttpError(400, "Bad token address");
    const p = await prices(env, mint);
    const g = await guardBuy({ mint, decimals: p.decimals, sol, solPriceUsd: p.solPriceUsd, tokenPriceUsd: p.tokenPriceUsd, maxDeviationPct: max });
    res = json({ ...g, symbol: p.symbol, attribution: ATTRIBUTION });
  } else if (url.pathname === "/v1/rpc" && req.method === "POST") {
    return rpcProxy(env, req);
  } else if (url.pathname.startsWith("/v1/seeker/")) {
    const w = url.pathname.slice("/v1/seeker/".length);
    if (!ADDRESS.test(w)) throw new HttpError(400, "Bad wallet address");
    res = json(await seeker(env, w));
  } else if (url.pathname === "/v1/verify" && req.method === "POST") {
    // Sign In With Solana: the badge is only granted to a wallet that proved it holds the key.
    const b: any = await req.json().catch(() => null);
    const address = String(b?.address ?? "");
    if (!ADDRESS.test(address)) throw new HttpError(400, "Bad wallet address");
    let check;
    try {
      check = await verifySignIn(address, fromBase64(String(b?.message ?? "")), fromBase64(String(b?.signature ?? "")));
    } catch {
      check = { ok: false, reason: "Could not read the signature" };
    }
    if (!check.ok) throw new HttpError(401, check.reason ?? "Sign-in failed");
    res = json({ verified: true, address, ...(await seeker(env, address)) });
  } else if (url.pathname === "/v1/swap" && req.method === "POST") {
    const body = await req.json().catch(() => null);
    const max = Math.min(10, Math.max(0.5, Number((body as any)?.max ?? maxDev)));
    res = json(await swap(env, body, max));
  } else throw new HttpError(404, "Not found");

  if (cacheable && res.ok) ctx.waitUntil(cache.put(req, res.clone()));
  return res;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      return await handle(req, env, ctx);
    } catch (e: any) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      if (e instanceof GuardError) return json({ error: e.message }, 422);
      return json({ error: "Something went wrong", detail: String(e?.message ?? e) }, 500);
    }
  },
};
