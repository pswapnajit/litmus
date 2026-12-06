// Turns CoinGecko onchain token data into plain-language risk checks.
// Pure functions: no fetch, so they are easy to test.

export type Level = "pass" | "warn" | "fail" | "unknown";

export interface Check {
  id: string;
  title: string;
  level: Level;
  says: string; // one plain sentence for a non-expert
  source: string; // the CoinGecko field it was read from
  value: string | number | null;
}

export interface Verdict {
  level: "high" | "caution" | "clear";
  title: string;
  summary: string;
}

export interface TokenFacts {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  image: string | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  coingeckoId: string | null;
  gtVerified: boolean;
  gtScore: number | null;
  holders: number | null;
  websites: string[];
  twitter: string | null;
}

export interface Report {
  token: TokenFacts;
  verdict: Verdict;
  checks: Check[];
  copyOf: { address: string; name: string; symbol: string; coingeckoId: string } | null;
  pool: { name: string; dex: string; address: string; createdAt: string | null; buys24h: number; sells24h: number; change24h: number | null } | null;
  fetchedAt: string;
  attribution: { text: string; url: string };
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function usd(n: number | null): string {
  if (n === null) return "unknown";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n === 0) return "$0";
  return `$${n.toPrecision(3)}`;
}

function age(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} minutes`;
  if (hours < 48) return `${Math.round(hours)} hours`;
  return `${Math.round(hours / 24)} days`;
}

/** token = /tokens/{addr}, info = /tokens/{addr}/info, pools = /tokens/{addr}/pools (all `data` objects). */
export interface Lookalike {
  address: string;
  name: string;
  symbol: string;
  coingeckoId: string | null;
}

/** lookalikes: tokens CoinGecko finds under the same symbol (from /onchain/search/pools). */
export function buildReport(token: any, info: any, pools: any[], now = Date.now(), lookalikes: Lookalike[] = []): Report {
  const t = token?.attributes ?? {};
  const i = info?.attributes ?? {};
  const address: string = t.address ?? i.address;
  const checks: Check[] = [];
  const add = (c: Check) => checks.push(c);
  const cgId: string | null = t.coingecko_coin_id ?? i.coingecko_coin_id ?? null;
  const created = pools.map((p) => Date.parse(p?.attributes?.pool_created_at)).filter((x) => Number.isFinite(x));
  const ageHours = created.length ? (now - Math.min(...created)) / 3_600_000 : null;
  // A CoinGecko-listed, GeckoTerminal-verified token with a month of history: a team mint
  // authority or treasury-heavy holder list is common there, so those become warnings.
  const established = !!cgId && i.gt_verified === true && ageHours !== null && ageHours > 30 * 24;

  // 0. Is this the real one?
  const sym = String(t.symbol ?? "").toLowerCase();
  const real = lookalikes.find((l) => l.address !== address && l.coingeckoId && l.symbol.toLowerCase() === sym);
  let copyOf: Report["copyOf"] = null;
  if (cgId)
    add({ id: "listed", title: "Listed on CoinGecko", level: "pass", says: `CoinGecko lists this exact address as ${t.name ?? i.name} (${t.symbol ?? i.symbol}).`, source: "token.coingecko_coin_id", value: cgId });
  else if (real) {
    copyOf = { address: real.address, name: real.name, symbol: real.symbol, coingeckoId: real.coingeckoId! };
    add({
      id: "listed",
      title: "Copycat token",
      level: "fail",
      says: `This is not the ${real.name} (${real.symbol}) that CoinGecko lists. The real one is at ${real.address.slice(0, 4)}…${real.address.slice(-4)}.`,
      source: "search/pools → coingecko_coin_id",
      value: real.address,
    });
  } else add({ id: "listed", title: "Not listed on CoinGecko", level: "unknown", says: "CoinGecko hasn't listed it as a coin yet. Most new tokens aren't.", source: "token.coingecko_coin_id", value: null });

  // 1. Mint authority
  add(
    i.mint_authority === "yes" && established
      ? { id: "mint", title: "Team can mint more", level: "warn", says: "Its team can still mint new tokens. That's normal for tokens with planned emissions, but it can water down what you hold.", source: "info.mint_authority", value: "yes" }
      : i.mint_authority === "yes"
      ? { id: "mint", title: "Creator can mint more", level: "fail", says: "Its creator can still create new tokens at any time, which can water down what you hold.", source: "info.mint_authority", value: "yes" }
      : i.mint_authority === "no"
        ? { id: "mint", title: "Supply is fixed", level: "pass", says: "No one can mint more of it.", source: "info.mint_authority", value: "no" }
        : { id: "mint", title: "Mint authority", level: "unknown", says: "CoinGecko does not say whether more can be minted.", source: "info.mint_authority", value: i.mint_authority ?? null },
  );
  // 2. Freeze authority
  add(
    i.freeze_authority === "yes"
      ? { id: "freeze", title: "Creator can freeze wallets", level: "fail", says: "Its creator can freeze your tokens, so you might not be able to sell them.", source: "info.freeze_authority", value: "yes" }
      : i.freeze_authority === "no"
        ? { id: "freeze", title: "No one can freeze it", level: "pass", says: "No one can freeze your tokens.", source: "info.freeze_authority", value: "no" }
        : { id: "freeze", title: "Freeze authority", level: "unknown", says: "CoinGecko does not say whether wallets can be frozen.", source: "info.freeze_authority", value: i.freeze_authority ?? null },
  );
  // 3. Honeypot
  add(
    i.is_honeypot === "yes"
      ? { id: "honeypot", title: "Flagged as a honeypot", level: "fail", says: "CoinGecko flags it as a honeypot: buyers may not be able to sell.", source: "info.is_honeypot", value: "yes" }
      : i.is_honeypot === "no"
        ? { id: "honeypot", title: "Not a honeypot", level: "pass", says: "CoinGecko's honeypot check passed.", source: "info.is_honeypot", value: "no" }
        : { id: "honeypot", title: "Honeypot check", level: "unknown", says: "CoinGecko has no honeypot verdict for it yet.", source: "info.is_honeypot", value: i.is_honeypot ?? null },
  );

  // 4. Liquidity
  const liquidity = num(t.total_reserve_in_usd);
  if (liquidity === null) add({ id: "liquidity", title: "Liquidity", level: "unknown", says: "CoinGecko has no liquidity figure for it.", source: "token.total_reserve_in_usd", value: null });
  else
    add({
      id: "liquidity",
      title: liquidity < 10_000 ? "Almost no liquidity" : liquidity < 100_000 ? "Thin liquidity" : "Deep liquidity",
      level: liquidity < 10_000 ? "fail" : liquidity < 100_000 ? "warn" : "pass",
      says:
        liquidity < 100_000
          ? `Only ${usd(liquidity)} sits in its trading pools, so even a small sale moves the price hard.`
          : `${usd(liquidity)} sits in its trading pools.`,
      source: "token.total_reserve_in_usd",
      value: Math.round(liquidity),
    });

  // 5. Holder concentration
  const top10 = num(i.holders?.distribution_percentage?.top_10);
  if (top10 === null) add({ id: "top10", title: "Holder concentration", level: "unknown", says: "CoinGecko has no holder breakdown for it.", source: "info.holders.distribution_percentage.top_10", value: null });
  else
    add({
      id: "top10",
      title: top10 >= 50 ? "A few wallets own most of it" : top10 >= 30 ? "Concentrated holders" : "Spread-out holders",
      level: top10 >= 50 && !established ? "fail" : top10 >= 30 ? "warn" : "pass",
      says: `The 10 largest wallets hold ${top10.toFixed(1)}% of the supply.${top10 >= 30 ? (established ? " For a listed project these are often team treasury and exchange wallets, but if they sell, the price drops." : " If they sell, the price can collapse.") : ""}`,
      source: "info.holders.distribution_percentage.top_10",
      value: Number(top10.toFixed(2)),
    });

  // 6. Holder count
  const holders = num(i.holders?.count);
  if (holders !== null)
    add({
      id: "holders",
      title: holders < 50 ? "Hardly anyone holds it" : holders < 500 ? "Few holders" : "Many holders",
      level: holders < 50 ? "fail" : holders < 500 ? "warn" : "pass",
      says: `${holders.toLocaleString("en-US")} wallets hold it.`,
      source: "info.holders.count",
      value: holders,
    });

  // 7. Age of the oldest pool
  if (ageHours !== null) {
    const hours = ageHours;
    add({
      id: "age",
      title: hours < 24 ? "Brand new" : hours < 24 * 7 ? "Less than a week old" : "Has a track record",
      level: hours < 24 ? "fail" : hours < 24 * 7 ? "warn" : "pass",
      says: `Its oldest trading pool is ${age(hours)} old.${hours < 24 * 7 ? " Most rug pulls happen in the first days." : ""}`,
      source: "pools[].pool_created_at",
      value: new Date(Math.min(...created)).toISOString(),
    });
  } else add({ id: "age", title: "Age", level: "unknown", says: "CoinGecko lists no trading pools for it.", source: "pools[].pool_created_at", value: null });

  // 8. Can people sell? (main pool where this token is the base)
  const own = pools.filter((p) => String(p?.relationships?.base_token?.data?.id ?? "").endsWith(`_${address}`));
  const main = own.sort((a, b) => (num(b.attributes?.reserve_in_usd) ?? 0) - (num(a.attributes?.reserve_in_usd) ?? 0))[0];
  let pool: Report["pool"] = null;
  if (main) {
    const a = main.attributes;
    const buys = num(a.transactions?.h24?.buys) ?? 0;
    const sells = num(a.transactions?.h24?.sells) ?? 0;
    const change = num(a.price_change_percentage?.h24);
    pool = { name: a.name, dex: main.relationships?.dex?.data?.id ?? "", address: a.address, createdAt: a.pool_created_at ?? null, buys24h: buys, sells24h: sells, change24h: change };
    if (buys + sells === 0) add({ id: "sells", title: "No trading", level: "warn", says: "Nobody traded it in the last 24 hours.", source: "pools[0].transactions.h24", value: "0 buys, 0 sells" });
    else if (sells === 0 && buys >= 20) add({ id: "sells", title: "Nobody is selling", level: "fail", says: `${buys} buys and no sells in 24 hours: a sign that selling may be blocked.`, source: "pools[0].transactions.h24", value: `${buys} buys, 0 sells` });
    else if (buys >= 50 && sells / buys < 0.1) add({ id: "sells", title: "Very few sells", level: "warn", says: `${buys} buys but only ${sells} sells in 24 hours. Check that selling works before you buy much.`, source: "pools[0].transactions.h24", value: `${buys} buys, ${sells} sells` });
    else add({ id: "sells", title: "People can sell", level: "pass", says: `${buys.toLocaleString("en-US")} buys and ${sells.toLocaleString("en-US")} sells in the last 24 hours.`, source: "pools[0].transactions.h24", value: `${buys} buys, ${sells} sells` });

    if (change !== null && change <= -50) add({ id: "move", title: "Crashing", level: "warn", says: `The price fell ${Math.abs(change).toFixed(0)}% in 24 hours.`, source: "pools[0].price_change_percentage.h24", value: change });
    else if (change !== null && change >= 300) add({ id: "move", title: "Pumping hard", level: "warn", says: `The price rose ${change.toFixed(0)}% in 24 hours. Late buyers of a pump often lose.`, source: "pools[0].price_change_percentage.h24", value: change });
  }

  // 9. Developer holding
  const dev = num(i.developer_holding_percentage);
  if (dev !== null && dev > 5)
    add({ id: "dev", title: "Creator holds a big bag", level: dev > 20 ? "fail" : "warn", says: `The creator's wallet still holds ${dev.toFixed(1)}% of the supply.`, source: "info.developer_holding_percentage", value: dev });

  // 10. GeckoTerminal score
  const score = num(i.gt_score);
  if (score !== null)
    add({
      id: "score",
      title: `GeckoTerminal score ${Math.round(score)}/100`,
      level: score < 25 ? "fail" : score < 50 ? "warn" : "pass",
      says: `CoinGecko's GeckoTerminal score, which rates pools, trading, holders and project info, is ${Math.round(score)} out of 100.`,
      source: "info.gt_score",
      value: Number(score.toFixed(1)),
    });

  const order: Record<Level, number> = { fail: 0, warn: 1, unknown: 2, pass: 3 };
  checks.sort((a, b) => order[a.level] - order[b.level]);

  return {
    token: {
      address,
      name: t.name ?? i.name ?? "Unknown token",
      symbol: t.symbol ?? i.symbol ?? "?",
      decimals: num(t.decimals) ?? num(i.decimals) ?? 0,
      image: (i.image?.small ?? t.image_url ?? null) === "missing.png" ? null : (i.image?.small ?? t.image_url ?? null),
      priceUsd: num(t.price_usd),
      marketCapUsd: num(t.market_cap_usd),
      fdvUsd: num(t.fdv_usd),
      liquidityUsd: liquidity,
      volume24hUsd: num(t.volume_usd?.h24),
      coingeckoId: cgId,
      gtVerified: i.gt_verified === true,
      gtScore: score,
      holders,
      websites: Array.isArray(i.websites) ? i.websites.slice(0, 3) : [],
      twitter: i.twitter_handle ?? null,
    },
    verdict: verdict(checks),
    checks,
    copyOf,
    pool,
    fetchedAt: new Date(now).toISOString(),
    attribution: { text: "Data from CoinGecko", url: "https://www.coingecko.com/en/api" },
  };
}

export function verdict(checks: Check[]): Verdict {
  const fails = checks.filter((c) => c.level === "fail");
  const warns = checks.filter((c) => c.level === "warn");
  const count = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (fails.length)
    return {
      level: "high",
      title: "High risk",
      summary: `${count(fails.length, "red flag")}${warns.length ? ` and ${count(warns.length, "warning")}` : ""}. ${fails[0].says}`,
    };
  if (warns.length >= 2)
    return { level: "caution", title: "Be careful", summary: `${count(warns.length, "warning")}. ${warns[0].says}` };
  return {
    level: "clear",
    title: "No red flags",
    summary: warns.length ? `One warning: ${warns[0].says} That is not a promise it's safe.` : "None of the checks failed. That is not a promise it's safe; only buy what you can afford to lose.",
  };
}
