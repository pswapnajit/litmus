import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildReport } from "../src/checks.ts";
import { recheck } from "../src/guard.ts";

const bonk = JSON.parse(readFileSync(new URL("./fixtures/bonk.json", import.meta.url), "utf8"));
const NOW = Date.parse("2026-12-06T00:00:00Z");

test("an established token has no red flags", () => {
  const r = buildReport(bonk.token, bonk.info, bonk.pools, NOW);
  assert.equal(r.token.symbol, "Bonk");
  assert.equal(r.checks.filter((c) => c.level === "fail").length, 0);
  assert.notEqual(r.verdict.level, "high");
  assert.equal(r.attribution.text, "Data from CoinGecko");
  assert.ok(r.pool && r.pool.buys24h > 0);
});

test("a fresh token with authorities and whales is high risk", () => {
  const info = structuredClone(bonk.info);
  Object.assign(info.attributes, { mint_authority: "yes", freeze_authority: "yes", developer_holding_percentage: "35" });
  info.attributes.holders = { count: 31, distribution_percentage: { top_10: "88.2" } };
  const token = structuredClone(bonk.token);
  token.attributes.total_reserve_in_usd = "4200";
  const pools = structuredClone(bonk.pools).slice(0, 1);
  pools[0].attributes.pool_created_at = "2026-12-05T21:00:00Z";
  pools[0].attributes.transactions.h24 = { buys: 140, sells: 0 };
  const r = buildReport(token, info, pools, NOW);
  assert.equal(r.verdict.level, "high");
  const fails = new Set(r.checks.filter((c) => c.level === "fail").map((c) => c.id));
  for (const id of ["mint", "freeze", "liquidity", "top10", "holders", "age", "sells", "dev"]) assert.ok(fails.has(id), id);
  assert.equal(r.checks[0].level, "fail"); // worst first
  assert.match(r.checks.find((c) => c.id === "age")!.says, /3 hours/);
});

test("missing fields are unknown, never pass", () => {
  const r = buildReport(bonk.token, { attributes: {} }, [], NOW);
  for (const id of ["mint", "freeze", "honeypot", "top10", "age"]) assert.equal(r.checks.find((c) => c.id === id)!.level, "unknown", id);
});

test("signing-time recheck blocks a quote whose minimum fell below the floor", () => {
  const q = { inAmount: "100000000", otherAmountThreshold: "1000000" }; // 0.1 SOL in, min 1 token (6 dp)
  assert.equal(recheck(q, 6, 100, 9.9, 3).ok, true); // $10 in, min $9.90 out
  assert.equal(recheck(q, 6, 100, 9.0, 3).ok, false); // min $9.00 < $9.70 floor
});

test("an unlisted token sharing a listed token's symbol is a copycat", () => {
  const token = structuredClone(bonk.token);
  token.attributes.coingecko_coin_id = null;
  token.attributes.address = "FakeBonk1111111111111111111111111111111111";
  const r = buildReport(token, { attributes: {} }, [], NOW, [{ address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", name: "Bonk", symbol: "Bonk", coingeckoId: "bonk" }]);
  const c = r.checks.find((x) => x.id === "listed")!;
  assert.equal(c.level, "fail");
  assert.equal(r.copyOf?.address, "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
  assert.equal(r.verdict.level, "high");
});

test("a listed, verified, older token's team mint authority is a warning, not a red flag", () => {
  const info = structuredClone(bonk.info);
  info.attributes.mint_authority = "yes";
  info.attributes.holders.distribution_percentage.top_10 = "61.5";
  const r = buildReport(bonk.token, info, bonk.pools, NOW);
  assert.equal(r.checks.find((c) => c.id === "mint")!.level, "warn");
  assert.equal(r.checks.find((c) => c.id === "top10")!.level, "warn");
  assert.equal(r.verdict.level, "caution");
});
