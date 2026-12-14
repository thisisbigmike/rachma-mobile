// Local-money rates from P2P markets, where people actually swap their naira,
// shillings or cedis for dollars on-chain. Binance P2P first; Bybit P2P where
// Binance has no market (Binance left Nigeria in 2024). Both list USDT, which
// trades one-for-one with USDC.
//
// buy:  local money you pay for one USDT (sellers' asks)
// sell: local money you get for one USDT (buyers' bids)

export type P2pRate = { buy: number; sell: number; source: 'Binance P2P' | 'Bybit P2P' }

const TOP = 5
const CACHE_MS = 2 * 60 * 1000
const cache = new Map<string, { at: number; value: Promise<P2pRate | null> }>()

// The middle of the best few ads, so one odd ad doesn't set the rate.
export function median(prices: number[]): number | null {
  const ok = prices.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b)
  if (!ok.length) return null
  const mid = Math.floor(ok.length / 2)
  return ok.length % 2 ? ok[mid] : (ok[mid - 1] + ok[mid]) / 2
}

async function binanceSide(fiat: string, tradeType: 'BUY' | 'SELL'): Promise<number | null> {
  const res = await fetch('https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ asset: 'USDT', fiat, tradeType, page: 1, rows: TOP, payTypes: [], publisherType: null }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) return null
  const body = (await res.json()) as { data?: { adv: { price: string } }[] }
  return median((body.data ?? []).map((d) => Number(d.adv.price)))
}

async function bybitSide(fiat: string, side: '1' | '0'): Promise<number | null> {
  const res = await fetch('https://api2.bybit.com/fiat/otc/item/online', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tokenId: 'USDT', currencyId: fiat, side, size: String(TOP), page: '1', amount: '', authMaker: false, canTrade: false }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) return null
  // Bybit's ad remarks can hold raw control characters, which strict JSON rejects.
  const text = (await res.text()).replace(/[\u0000-\u001f]+/g, ' ')
  const body = JSON.parse(text) as { result?: { items?: { price: string }[] } }
  return median((body.result?.items ?? []).map((i) => Number(i.price)))
}

async function fetchRate(fiat: string): Promise<P2pRate | null> {
  const code = fiat.toUpperCase()
  // Binance: BUY lists sellers (what you pay), SELL lists buyers (what you get).
  const [bBuy, bSell] = await Promise.all([binanceSide(code, 'BUY').catch(() => null), binanceSide(code, 'SELL').catch(() => null)])
  if (bBuy && bSell) return { buy: bBuy, sell: bSell, source: 'Binance P2P' }
  // Bybit: side "1" is the buy tab (sellers' asks), side "0" the sell tab (buyers' bids).
  const [yBuy, ySell] = await Promise.all([bybitSide(code, '1').catch(() => null), bybitSide(code, '0').catch(() => null)])
  if (yBuy && ySell) return { buy: yBuy, sell: ySell, source: 'Bybit P2P' }
  return null
}

export function p2pRate(fiat: string): Promise<P2pRate | null> {
  const hit = cache.get(fiat)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value
  const value = fetchRate(fiat).catch(() => null)
  cache.set(fiat, { at: Date.now(), value })
  return value
}
