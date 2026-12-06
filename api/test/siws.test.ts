import { test } from "node:test";
import assert from "node:assert/strict";
import { SIGN_IN_STATEMENT, base58Decode, verifySignIn } from "../src/siws.ts";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58Encode(b: Uint8Array) {
  let n = BigInt("0x" + Buffer.from(b).toString("hex"));
  let s = "";
  while (n > 0n) {
    s = ALPHABET[Number(n % 58n)] + s;
    n /= 58n;
  }
  for (const x of b) {
    if (x !== 0) break;
    s = "1" + s;
  }
  return s;
}

async function wallet() {
  const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  return { kp, address: base58Encode(raw) };
}
const msg = (address: string, issued: string) =>
  new TextEncoder().encode(
    `litmus-api.alibi-line.workers.dev wants you to sign in with your Solana account:\n${address}\n\n${SIGN_IN_STATEMENT}\n\nURI: https://litmus-api.alibi-line.workers.dev\nVersion: 1\nChain ID: mainnet\nNonce: abc12345\nIssued At: ${issued}`,
  );

test("base58 round trip", () => {
  assert.equal(base58Decode("11111111111111111111111111111111").length, 32);
});

test("a real wallet signature passes; tampering, other wallets and old messages fail", async () => {
  const a = await wallet();
  const b = await wallet();
  const now = Date.now();
  const m = msg(a.address, new Date(now).toISOString());
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, a.kp.privateKey, m));
  assert.deepEqual(await verifySignIn(a.address, m, sig, now), { ok: true });

  const bad = sig.slice();
  bad[0] ^= 1;
  assert.equal((await verifySignIn(a.address, m, bad, now)).ok, false);
  assert.equal((await verifySignIn(b.address, m, sig, now)).reason, "Signed for a different address");
  assert.equal((await verifySignIn(a.address, m, sig, now + 60 * 60_000)).reason, "Sign-in expired");
});

test("accepts a message and signature passed as base64 text bytes", async () => {
  const a = await wallet();
  const now = Date.now();
  const m = msg(a.address, new Date(now).toISOString());
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, a.kp.privateKey, m));
  const asText = (b: Uint8Array) => new TextEncoder().encode(Buffer.from(b).toString("base64"));
  assert.deepEqual(await verifySignIn(a.address, asText(m), asText(sig), now), { ok: true });
});
