import { SOL_MINT, type PriceSeries } from './coingecko.js'
import type { HeliusTx } from './helius.js'

// Turns raw transactions into the wallet's own balance changes, then values each
// change in USD at the time it happened.

export type Leg = { mint: string; amount: number }
export type Kind = 'trade' | 'received' | 'sent'
export type Event = { signature: string; timestamp: number; source: string; kind: Kind; legs: Leg[] }

export type PriceFrom = 'market' | 'pool' | 'implied'
export type PricedLeg = Leg & { usd: number | null; priceFrom: PriceFrom | null }
export type PricedEvent = Omit<Event, 'legs'> & { legs: PricedLeg[] }

// Opening and closing token accounts moves about 0.002 SOL of rent. Next to a
// token change that is noise, not a trade, unless Helius parsed it as a swap.
const RENT_NOISE_SOL = 0.0025
const STABLES = new Set([
  SOL_MINT,
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
])

// The wallet's net change per token in one transaction. Native SOL and wrapped
// SOL count as one token, and the network fee is left out.
export function toEvent(tx: HeliusTx, wallet: string): Event | null {
  if (tx.transactionError) return null
  const totals = new Map<string, number>()
  const add = (mint: string, amount: number) => totals.set(mint, (totals.get(mint) ?? 0) + amount)

  for (const entry of tx.accountData) {
    if (entry.account === wallet) {
      const lamports = entry.nativeBalanceChange + (tx.feePayer === wallet ? tx.fee : 0)
      add(SOL_MINT, lamports / 1e9)
    }
    for (const change of entry.tokenBalanceChanges) {
      if (change.userAccount !== wallet) continue
      const { tokenAmount, decimals } = change.rawTokenAmount
      add(change.mint, Number(tokenAmount) / 10 ** decimals)
    }
  }

  let legs = [...totals].map(([mint, amount]) => ({ mint, amount })).filter((l) => Math.abs(l.amount) > 1e-12)
  if (tx.type !== 'SWAP' && legs.some((l) => l.mint !== SOL_MINT)) {
    legs = legs.filter((l) => l.mint !== SOL_MINT || Math.abs(l.amount) > RENT_NOISE_SOL)
  }
  if (!legs.length) return null
  const hasIn = legs.some((l) => l.amount > 0)
  const hasOut = legs.some((l) => l.amount < 0)
  const kind: Kind = hasIn && hasOut ? 'trade' : hasIn ? 'received' : 'sent'
  return { signature: tx.signature, timestamp: tx.timestamp, source: tx.source, kind, legs }
}

// The price nearest to a moment, if there is one close enough to trust.
export function priceAt(series: PriceSeries | undefined, ts: number): number | null {
  const pts = series?.points
  if (!pts?.length) return null
  let lo = 0
  let hi = pts.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (pts[mid][0] < ts) lo = mid + 1
    else hi = mid
  }
  const best = [pts[lo], pts[lo - 1]].filter(Boolean).sort((a, b) => Math.abs(a[0] - ts) - Math.abs(b[0] - ts))[0]
  return Math.abs(best[0] - ts) <= series!.stepS * 1.5 ? best[1] : null
}

// Values every leg. In a trade both sides are worth the same, so when one side is
// SOL or a stablecoin (or is the only side with a price), its value is used for
// the other side too. That also prices tokens CoinGecko has no price for.
export function priceEvent(event: Event, series: Map<string, PriceSeries>): PricedEvent {
  const legs: PricedLeg[] = event.legs.map((leg) => {
    const s = series.get(leg.mint)
    const price = priceAt(s, event.timestamp)
    return {
      ...leg,
      usd: price === null ? null : Math.abs(leg.amount) * price,
      priceFrom: price === null ? null : s!.from,
    }
  })
  if (event.kind !== 'trade') return { ...event, legs }

  const side = (sign: 1 | -1) => legs.filter((l) => Math.sign(l.amount) === sign)
  const valued = (ls: PricedLeg[]) => ls.length > 0 && ls.every((l) => l.usd !== null)
  const total = (ls: PricedLeg[]) => ls.reduce((s, l) => s + (l.usd ?? 0), 0)
  const solid = (ls: PricedLeg[]) => valued(ls) && ls.every((l) => STABLES.has(l.mint))

  const ins = side(1)
  const outs = side(-1)
  const [anchor, other] = solid(outs)
    ? [outs, ins]
    : solid(ins)
      ? [ins, outs]
      : valued(outs) && !valued(ins)
        ? [outs, ins]
        : valued(ins) && !valued(outs)
          ? [ins, outs]
          : [null, null]
  if (anchor && other!.length === 1) {
    const leg = other![0]
    const usd = total(anchor)
    Object.assign(leg, {
      usd,
      priceFrom: leg.priceFrom && Math.abs((leg.usd ?? 0) - usd) < 1e-9 ? leg.priceFrom : 'implied',
    })
  }
  return { ...event, legs }
}

// The time span each token needs prices for.
export function priceWindows(events: Event[]): Map<string, { from: number; to: number; uses: number }> {
  const windows = new Map<string, { from: number; to: number; uses: number }>()
  for (const e of events) {
    for (const { mint } of e.legs) {
      const w = windows.get(mint)
      if (w)
        Object.assign(w, { from: Math.min(w.from, e.timestamp), to: Math.max(w.to, e.timestamp), uses: w.uses + 1 })
      else windows.set(mint, { from: e.timestamp, to: e.timestamp, uses: 1 })
    }
  }
  return windows
}
