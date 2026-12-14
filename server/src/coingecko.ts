import { coingecko } from './config.js'

// CoinGecko prices for the history: the coins API for listed tokens, and
// GeckoTerminal pool candles (CoinGecko's on-chain API) for tokens it doesn't list.

const HOSTS = { pro: 'https://pro-api.coingecko.com/api/v3', demo: 'https://api.coingecko.com/api/v3' }
export const SOL_MINT = 'So11111111111111111111111111111111111111112'

class NotFound extends Error {}

export async function cg(path: string, query: Record<string, string | number> = {}): Promise<unknown> {
  const { key, plan } = coingecko()
  const url = new URL(HOSTS[plan] + path)
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v))
  const headers = { accept: 'application/json', [plan === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key']: key }
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers })
    if (res.ok) return res.json()
    if (res.status === 404) throw new NotFound(path)
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2 ** (attempt + 1) * 1000))
      continue
    }
    throw new Error(`CoinGecko ${path} returned ${res.status}`)
  }
}

// Price points as [unix seconds, USD], oldest first, and how far apart they are.
export type PriceSeries = { points: [number, number][]; stepS: number; from: 'market' | 'pool' }

const DAY = 86_400

// CoinGecko returns hourly points for ranges up to 90 days and daily ones beyond.
async function marketSeries(mint: string, fromS: number, toS: number): Promise<PriceSeries> {
  const path =
    mint === SOL_MINT ? '/coins/solana/market_chart/range' : `/coins/solana/contract/${mint}/market_chart/range`
  const body = (await cg(path, { vs_currency: 'usd', from: fromS - DAY, to: toS + DAY })) as {
    prices?: [number, number][]
  }
  const points = (body.prices ?? []).map(([ms, p]) => [Math.floor(ms / 1000), p] as [number, number])
  return { points, stepS: toS - fromS <= 88 * DAY ? 3600 : DAY, from: 'market' }
}

// Daily closes from the token's busiest pool, for tokens CoinGecko doesn't list.
async function poolSeries(mint: string, toS: number): Promise<PriceSeries | null> {
  const pools = (await cg(`/onchain/networks/solana/tokens/${mint}/pools`)) as {
    data?: { attributes: { address: string } }[]
  }
  const pool = pools.data?.[0]?.attributes.address
  if (!pool) return null
  const body = (await cg(`/onchain/networks/solana/pools/${pool}/ohlcv/day`, {
    token: mint,
    currency: 'usd',
    limit: 1000,
    before_timestamp: toS + DAY,
  })) as { data?: { attributes?: { ohlcv_list?: number[][] } } }
  const points = (body.data?.attributes?.ohlcv_list ?? [])
    .map((c) => [c[0], c[4]] as [number, number])
    .sort((a, b) => a[0] - b[0])
  return points.length ? { points, stepS: DAY, from: 'pool' } : null
}

export async function priceSeries(mint: string, fromS: number, toS: number): Promise<PriceSeries | null> {
  try {
    const series = await marketSeries(mint, fromS, toS)
    if (series.points.length) return series
  } catch (e) {
    if (!(e instanceof NotFound)) throw e
  }
  try {
    return await poolSeries(mint, toS)
  } catch (e) {
    if (e instanceof NotFound) return null
    throw e
  }
}

export type TokenMeta = { symbol: string; name: string; image: string | null }

export async function tokenMeta(mints: string[]): Promise<Record<string, TokenMeta>> {
  const out: Record<string, TokenMeta> = {}
  for (let i = 0; i < mints.length; i += 30) {
    const batch = mints.slice(i, i + 30)
    const body = (await cg(`/onchain/networks/solana/tokens/multi/${batch.join(',')}`).catch(() => ({}))) as {
      data?: { attributes: { address: string; symbol?: string; name?: string; image_url?: string | null } }[]
    }
    for (const { attributes: a } of body.data ?? []) {
      out[a.address] = {
        symbol: a.symbol ?? '?',
        name: a.name ?? a.address,
        image: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
      }
    }
  }
  out[SOL_MINT] = { symbol: 'SOL', name: 'Solana', image: out[SOL_MINT]?.image ?? null }
  return out
}

// Live market numbers for each token, from CoinGecko's on-chain data: the
// token's price and liquidity, and from its busiest pool how price, volume and
// trading changed over the last hour and day.
export type LiveToken = TokenMeta & {
  mint: string
  priceUsd: number | null
  liquidityUsd: number | null
  change1h: number | null
  change24h: number | null
  volume1h: number | null
  volume24h: number | null
  buyers1h: number | null
  sellers1h: number | null
}

type Windows = Partial<Record<'m5' | 'h1' | 'h6' | 'h24', string | number | null>>
type Trades = Partial<Record<'h1' | 'h24', { buyers?: number; sellers?: number }>>
const num = (v: unknown) =>
  v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null

export async function liveTokens(mints: string[]): Promise<LiveToken[]> {
  const out: LiveToken[] = []
  for (let i = 0; i < mints.length; i += 30) {
    const batch = mints.slice(i, i + 30)
    const body = (await cg(`/onchain/networks/solana/tokens/multi/${batch.join(',')}`, { include: 'top_pools' })) as {
      data?: {
        attributes: {
          address: string
          symbol?: string
          name?: string
          image_url?: string | null
          price_usd?: string | null
          total_reserve_in_usd?: string | null
        }
        relationships?: { top_pools?: { data?: { id: string }[] } }
      }[]
      included?: {
        id: string
        attributes: { price_change_percentage?: Windows; volume_usd?: Windows; transactions?: Trades }
      }[]
    }
    const pools = new Map((body.included ?? []).map((p) => [p.id, p.attributes]))
    for (const t of body.data ?? []) {
      const a = t.attributes
      const pool = pools.get(t.relationships?.top_pools?.data?.[0]?.id ?? '')
      out.push({
        mint: a.address,
        symbol: a.symbol ?? '?',
        name: a.name ?? a.address,
        image: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
        priceUsd: num(a.price_usd),
        liquidityUsd: num(a.total_reserve_in_usd),
        change1h: num(pool?.price_change_percentage?.h1),
        change24h: num(pool?.price_change_percentage?.h24),
        volume1h: num(pool?.volume_usd?.h1),
        volume24h: num(pool?.volume_usd?.h24),
        buyers1h: num(pool?.transactions?.h1?.buyers),
        sellers1h: num(pool?.transactions?.h1?.sellers),
      })
    }
  }
  // The on-chain API has no price for some quote tokens (USDC among them): ask
  // the coins API for those.
  const unpriced = out.filter((t) => t.priceUsd === null)
  for (let i = 0; i < unpriced.length; i += 50) {
    const batch = unpriced.slice(i, i + 50)
    const prices = (await cg('/simple/token_price/solana', {
      contract_addresses: batch.map((t) => t.mint).join(','),
      vs_currencies: 'usd',
      include_24hr_change: 'true',
    }).catch(() => ({}))) as Record<string, { usd?: number; usd_24h_change?: number }>
    for (const t of batch) {
      const p = prices[t.mint] ?? prices[t.mint.toLowerCase()]
      if (p?.usd !== undefined) {
        t.priceUsd = p.usd
        t.change24h ??= num(p.usd_24h_change)
      }
    }
  }
  return out
}

// Spot prices from the coins API, e.g. what one USDC is worth in each local currency.
export async function coingeckoSimple(ids: string[], vsCurrencies: string[]): Promise<Record<string, Record<string, number>>> {
  return (await cg('/simple/price', { ids: ids.join(','), vs_currencies: vsCurrencies.join(',') })) as Record<string, Record<string, number>>
}
