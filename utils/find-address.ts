import { PublicKey } from '@solana/web3.js'

export function isAddress(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false
  try {
    return new PublicKey(s).toBytes().length === 32
  } catch {
    return false
  }
}

/**
 * Finds the token address in whatever a QR code or the clipboard holds: a bare address,
 * a Solana Pay link (solana:<recipient>?spl-token=<mint>), or a link from DEX Screener,
 * GeckoTerminal, Jupiter, Birdeye, Solscan or pump.fun.
 */
export function findAddress(text: string): string | null {
  const t = text.trim()
  if (/^solana:/i.test(t)) {
    const mint = /[?&]spl-token=([1-9A-HJ-NP-Za-km-z]{32,44})/.exec(t)?.[1]
    if (mint && isAddress(mint)) return mint
  }
  const parts = t.split(/[^1-9A-HJ-NP-Za-km-z]+/).filter((p) => p.length >= 32 && p.length <= 44 && isAddress(p))
  // In links the token comes last (jup.ag/swap/SOL-<mint>).
  return parts.length ? parts[parts.length - 1] : null
}

export const short = (a: string, n = 4) => `${a.slice(0, n)}…${a.slice(-n)}`
