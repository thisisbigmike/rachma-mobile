import { priceSeries, tokenMeta, type PriceSeries, type TokenMeta } from './coingecko.js'
import { walletTransactions } from './helius.js'
import { priceEvent, priceWindows, toEvent, type PricedEvent } from './history.js'

// A wallet's whole history, valued in USD. The app works out profit and loss
// from it; the server only gathers and prices the data.

export type History = {
  address: string
  fetchedAt: string
  // True when the wallet has more transactions than one report reads.
  truncated: boolean
  // Tokens left without a price because the report already prices the most-used ones.
  skippedMints: string[]
  events: PricedEvent[]
  tokens: Record<string, TokenMeta>
}

const MAX_TXS = 2000
const MAX_PRICED_MINTS = 80
const CACHE_MS = 10 * 60 * 1000
const cache = new Map<string, { at: number; history: Promise<History> }>()

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    }),
  )
  return out
}

async function build(address: string): Promise<History> {
  const { txs, truncated } = await walletTransactions(address, MAX_TXS)
  const events = txs
    .map((tx) => toEvent(tx, address))
    .filter((e) => e !== null)
    .reverse()

  const windows = [...priceWindows(events)].sort((a, b) => b[1].uses - a[1].uses)
  const priced = windows.slice(0, MAX_PRICED_MINTS)
  const series = new Map<string, PriceSeries>()
  await mapLimit(priced, 4, async ([mint, w]) => {
    const s = await priceSeries(mint, w.from, w.to).catch(() => null)
    if (s) series.set(mint, s)
  })

  return {
    address,
    fetchedAt: new Date().toISOString(),
    truncated,
    skippedMints: windows.slice(MAX_PRICED_MINTS).map(([mint]) => mint),
    events: events.map((e) => priceEvent(e, series)),
    tokens: await tokenMeta(windows.map(([mint]) => mint)),
  }
}

export function getHistory(address: string, fresh = false): Promise<History> {
  const hit = cache.get(address)
  if (hit && !fresh && Date.now() - hit.at < CACHE_MS) return hit.history
  const history = build(address)
  cache.set(address, { at: Date.now(), history })
  history.catch(() => cache.delete(address))
  return history
}
