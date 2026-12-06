export type Level = 'pass' | 'warn' | 'fail' | 'unknown'

export interface Check {
  id: string
  title: string
  level: Level
  says: string
  source: string
  value: string | number | null
}

export interface Report {
  token: {
    address: string
    name: string
    symbol: string
    decimals: number
    image: string | null
    priceUsd: number | null
    marketCapUsd: number | null
    fdvUsd: number | null
    liquidityUsd: number | null
    volume24hUsd: number | null
    coingeckoId: string | null
    gtVerified: boolean
    gtScore: number | null
    holders: number | null
    websites: string[]
    twitter: string | null
  }
  verdict: { level: 'high' | 'caution' | 'clear'; title: string; summary: string }
  checks: Check[]
  copyOf: { address: string; name: string; symbol: string; coingeckoId: string } | null
  pool: { name: string; dex: string; address: string; createdAt: string | null; buys24h: number; sells24h: number; change24h: number | null } | null
  resolvedFrom?: { pool: string; name: string | null }
  fetchedAt: string
  attribution: { text: string; url: string }
}

export interface Quote {
  ok: boolean
  reason: string
  sol: number
  inUsd: number
  outTokens: number
  outUsd: number
  deviationPct: number
  maxDeviationPct: number
  floorUsd: number
  minOutTokens: number
  minOutUsd: number
  slippageBps: number
  priceImpactPct: number
  route: string[]
  prices: { sol: number; token: number }
  symbol: string
  quote: unknown
}

export interface SwapBuild {
  transaction: string
  lastValidBlockHeight: number
  simulation: { ok: boolean; error: string | null; units: number | null }
}

export interface SearchResult {
  address: string
  name: string
  symbol: string
  image: string | null
  liquidityUsd: number
  priceUsd: number
}
