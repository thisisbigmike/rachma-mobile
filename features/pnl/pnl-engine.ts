import type { HistoryEvent } from '@/features/history/history-types'

// Realized profit and loss for one calendar year, in USD, from the wallet's
// priced history. Cost is first in, first out per token, built from the whole
// history so tokens bought in earlier years carry their real cost. Transfers in
// and out move tokens without realizing anything.

export type Sale = {
  signature: string
  timestamp: number
  mint: string
  amount: number
  proceeds: number | null
  cost: number | null
  // Null when the proceeds or the cost isn't known.
  pnl: number | null
  // The buys the sold tokens came from, oldest first.
  from: Piece[]
}

// Part of a sale traced back to the buy (or transfer in) it came from.
export type Piece = { signature: string; amount: number; cost: number | null }

// Tokens still held after the last transaction, with what they cost.
export type Position = { mint: string; amount: number; cost: number | null; buys: string[] }

export type TokenTotal = { mint: string; sales: number; proceeds: number; cost: number; pnl: number }

export type YearSummary = {
  year: number
  proceeds: number
  cost: number
  profit: number
  loss: number
  net: number
  sales: Sale[]
  byToken: TokenTotal[]
  // Sales whose result can't be worked out: no price, or the tokens arrived before the history starts.
  incomplete: number
  // Balance changes in the year with no USD price.
  unpriced: number
  // What is left in each token at the end of the year (or now, for this year).
  positions: Position[]
}

type Lot = { amount: number; unitCost: number | null; from: string }
const DUST = 1e-9

export function yearBounds(year: number): [number, number] {
  return [Date.UTC(year, 0, 1) / 1000, Date.UTC(year + 1, 0, 1) / 1000]
}

export function yearsIn(events: HistoryEvent[]): number[] {
  return [...new Set(events.map((e) => new Date(e.timestamp * 1000).getUTCFullYear()))].sort((a, b) => b - a)
}

export function summarize(events: HistoryEvent[], year: number): YearSummary {
  const [start, end] = yearBounds(year)
  const lots = new Map<string, Lot[]>()
  const sales: Sale[] = []
  let unpriced = 0

  const acquire = (mint: string, amount: number, usd: number | null, from: string) => {
    const list = lots.get(mint) ?? []
    list.push({ amount, unitCost: usd === null ? null : usd / amount, from })
    lots.set(mint, list)
  }

  // Takes tokens out of the oldest lots. Returns their cost, or null if any part
  // of it is unknown, and the buys they came from.
  const consume = (mint: string, amount: number): { cost: number | null; from: Piece[] } => {
    const list = lots.get(mint) ?? []
    const from: Piece[] = []
    let left = amount
    let cost: number | null = 0
    while (left > DUST && list.length) {
      const lot = list[0]
      const take = Math.min(lot.amount, left)
      const pieceCost = lot.unitCost === null ? null : take * lot.unitCost
      cost = cost === null || pieceCost === null ? null : cost + pieceCost
      from.push({ signature: lot.from, amount: take, cost: pieceCost })
      lot.amount -= take
      left -= take
      if (lot.amount <= DUST) list.shift()
    }
    return { cost: left > DUST * Math.max(1, amount) ? null : cost, from }
  }

  const sorted = [...events].sort((a, b) => a.timestamp - b.timestamp)
  for (const e of sorted) {
    if (e.timestamp >= end) break
    const inYear = e.timestamp >= start
    if (inYear) unpriced += e.legs.filter((l) => l.usd === null).length

    // Sales first, so a token bought and sold in one swap can't be its own cost.
    for (const leg of e.legs.filter((l) => l.amount < 0)) {
      const amount = -leg.amount
      const { cost, from } = consume(leg.mint, amount)
      if (e.kind !== 'trade' || !inYear) continue
      const pnl = leg.usd === null || cost === null ? null : leg.usd - cost
      sales.push({
        signature: e.signature,
        timestamp: e.timestamp,
        mint: leg.mint,
        amount,
        proceeds: leg.usd,
        cost,
        pnl,
        from,
      })
    }
    for (const leg of e.legs.filter((l) => l.amount > 0)) acquire(leg.mint, leg.amount, leg.usd, e.signature)
  }

  const known = sales.filter((s) => s.pnl !== null)
  const byMint = new Map<string, TokenTotal>()
  for (const s of known) {
    const t = byMint.get(s.mint) ?? { mint: s.mint, sales: 0, proceeds: 0, cost: 0, pnl: 0 }
    t.sales += 1
    t.proceeds += s.proceeds!
    t.cost += s.cost!
    t.pnl += s.pnl!
    byMint.set(s.mint, t)
  }
  const profit = known.reduce((sum, s) => sum + Math.max(0, s.pnl!), 0)
  const loss = known.reduce((sum, s) => sum + Math.min(0, s.pnl!), 0)
  return {
    year,
    proceeds: known.reduce((sum, s) => sum + s.proceeds!, 0),
    cost: known.reduce((sum, s) => sum + s.cost!, 0),
    profit,
    loss,
    net: profit + loss,
    sales,
    byToken: [...byMint.values()].sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl)),
    incomplete: sales.length - known.length,
    unpriced,
    positions: [...lots]
      .map(([mint, list]) => ({
        mint,
        amount: list.reduce((sum, l) => sum + l.amount, 0),
        cost: list.some((l) => l.unitCost === null) ? null : list.reduce((sum, l) => sum + l.amount * l.unitCost!, 0),
        buys: list.map((l) => l.from),
      }))
      .filter((p) => p.amount > DUST),
  }
}

// Net realized profit or loss for each month of the year (January first), from
// the sales whose result is known.
export function monthlyPnl(sales: Sale[]): number[] {
  const months = new Array<number>(12).fill(0)
  for (const s of sales) {
    if (s.pnl !== null) months[new Date(s.timestamp * 1000).getUTCMonth()] += s.pnl
  }
  return months
}

// The share of sales with a known result that made money, or null with none.
export function winRate(sales: Sale[]): number | null {
  const known = sales.filter((s) => s.pnl !== null)
  return known.length ? known.filter((s) => s.pnl! > 0).length / known.length : null
}

// Why the user bought, as they tagged it in the journal.
export const REASONS = ['Chart', 'News', 'Tip', 'FOMO', 'Long term', 'Other'] as const
export type Reason = (typeof REASONS)[number]
export type Journal = Record<string, { reason: Reason; note?: string; at: number }>
export type ReasonTotal = { reason: Reason | 'Untagged'; pnl: number; sales: number; wins: number }

// Realized profit and loss grouped by why the user bought what they later sold.
// A sale made from several buys is split between them by amount.
export function pnlByReason(sales: Sale[], journal: Journal): ReasonTotal[] {
  const totals = new Map<ReasonTotal['reason'], ReasonTotal>()
  for (const s of sales) {
    if (s.pnl === null || s.proceeds === null) continue
    const seen = new Set<ReasonTotal['reason']>()
    for (const piece of s.from) {
      if (piece.cost === null) continue
      const reason = journal[piece.signature]?.reason ?? 'Untagged'
      const pnl = (s.proceeds * piece.amount) / s.amount - piece.cost
      const t = totals.get(reason) ?? { reason, pnl: 0, sales: 0, wins: 0 }
      t.pnl += pnl
      if (!seen.has(reason)) {
        t.sales += 1
        if (s.pnl > 0) t.wins += 1
        seen.add(reason)
      }
      totals.set(reason, t)
    }
  }
  return [...totals.values()].sort((a, b) => b.pnl - a.pnl)
}
