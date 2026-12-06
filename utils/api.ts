import { API_URL } from '@/constants/app-config'
import type { Quote, Report, SearchResult, SwapBuild } from '@/types/litmus'

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, init)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `The Litmus API answered ${res.status}`)
  return body as T
}

export const api = {
  report: (mint: string) => call<Report>(`/v1/report/${mint}`),
  search: (q: string) => call<{ results: SearchResult[] }>(`/v1/search?q=${encodeURIComponent(q)}`),
  quote: (mint: string, sol: number, max: number) => call<Quote>(`/v1/quote?mint=${mint}&sol=${sol}&max=${max}`),
  swap: (quote: unknown, wallet: string, max: number) =>
    call<SwapBuild>('/v1/swap', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ quote, wallet, max }),
    }),
  verify: (address: string, message: string, signature: string) =>
    call<{ verified: boolean; seeker: boolean; mint: string | null }>('/v1/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address, message, signature }),
    }),
  seeker: (wallet: string) => call<{ seeker: boolean; mint: string | null }>(`/v1/seeker/${wallet}`),
}
