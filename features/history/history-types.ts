// The priced wallet history the API returns (server/src/report.ts).

export type PriceFrom = 'market' | 'pool' | 'implied'
export type Leg = { mint: string; amount: number; usd: number | null; priceFrom: PriceFrom | null }
export type EventKind = 'trade' | 'received' | 'sent'
export type HistoryEvent = { signature: string; timestamp: number; source: string; kind: EventKind; legs: Leg[] }
export type TokenMeta = { symbol: string; name: string; image: string | null }

export type History = {
  address: string
  fetchedAt: string
  truncated: boolean
  skippedMints: string[]
  events: HistoryEvent[]
  tokens: Record<string, TokenMeta>
}
