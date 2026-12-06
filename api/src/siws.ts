// Sign In With Solana: checks that a wallet really signed the Litmus sign-in message.
// The signature proves the person holds the key, so a Seeker badge cannot be claimed by pasting someone else's address.

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Decode(s: string): Uint8Array {
  const bytes: number[] = [];
  for (const c of s) {
    let carry = ALPHABET.indexOf(c);
    if (carry < 0) throw new Error("Bad base58");
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (const c of s) {
    if (c !== "1") break;
    bytes.push(0);
  }
  return new Uint8Array(bytes.reverse());
}

export function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const SIGN_IN_STATEMENT = "Sign in to Litmus. This costs nothing and moves no funds.";
const MAX_AGE_MS = 10 * 60_000;

export interface SignInCheck {
  ok: boolean;
  reason?: string;
}

// Parses the SIWS message the wallet built and signed (CAIP-122 text format).
export async function verifySignIn(address: string, message: Uint8Array, signature: Uint8Array, now = Date.now()): Promise<SignInCheck> {
  const text = new TextDecoder().decode(message);
  const lines = text.split("\n");
  if (!/ wants you to sign in with your Solana account:$/.test(lines[0] ?? "")) return { ok: false, reason: "Not a sign-in message" };
  if ((lines[1] ?? "").trim() !== address) return { ok: false, reason: "Signed for a different address" };
  if (!text.includes(SIGN_IN_STATEMENT)) return { ok: false, reason: "Not a Litmus sign-in" };
  const issued = text.match(/^Issued At: (.+)$/m)?.[1];
  const t = issued ? Date.parse(issued) : NaN;
  if (!Number.isFinite(t) || Math.abs(now - t) > MAX_AGE_MS) return { ok: false, reason: "Sign-in expired" };

  const pub = base58Decode(address);
  if (pub.length !== 32 || signature.length !== 64) return { ok: false, reason: "Bad key or signature" };
  const key = await crypto.subtle.importKey("raw", pub, { name: "Ed25519" }, false, ["verify"]);
  const valid = await crypto.subtle.verify({ name: "Ed25519" }, key, signature, message);
  return valid ? { ok: true } : { ok: false, reason: "Signature does not match" };
}
