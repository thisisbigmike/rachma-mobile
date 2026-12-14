import { liveTokens, type LiveToken } from './coingecko.js'
import { walletBalances } from './helius.js'

// What the wallet holds right now, valued with CoinGecko's live on-chain prices,
// with the last hour and day of each token's market. The app works out
// unrealized profit and loss and "what moved" from it.

export type Holding = LiveToken & { amount: number; valueUsd: number | null }
export type Holdings = { address: string; fetchedAt: string; holdings: Holding[] }

const CACHE_MS = 60 * 1000
const MAX_TOKENS = 90
const cache = new Map<string, { at: number; holdings: Promise<Holdings> }>()

async function build(address: string): Promise<Holdings> {
  const balances = await walletBalances(address)
  const mints = [...balances.keys()].slice(0, MAX_TOKENS)
  const live = new Map((await liveTokens(mints)).map((t) => [t.mint, t]))
  const holdings = mints
    .map((mint) => {
      const amount = balances.get(mint)!
      const t = live.get(mint)
      const base: LiveToken = t ?? {
        mint,
        symbol: '?',
        name: mint,
        image: null,
        priceUsd: null,
        liquidityUsd: null,
        change1h: null,
        change24h: null,
        volume1h: null,
        volume24h: null,
        buyers1h: null,
        sellers1h: null,
      }
      return { ...base, amount, valueUsd: base.priceUsd === null ? null : amount * base.priceUsd }
    })
    // Dust worth under a hundredth of a cent clutters the list and the alerts;
    // anything above it counts towards the wallet's total.
    .filter((h) => h.valueUsd === null || h.valueUsd >= 0.0001)
    .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1))
  return { address, fetchedAt: new Date().toISOString(), holdings }
}

export function getHoldings(address: string): Promise<Holdings> {
  const hit = cache.get(address)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.holdings
  const holdings = build(address)
  cache.set(address, { at: Date.now(), holdings })
  holdings.catch(() => cache.delete(address))
  return holdings
}
