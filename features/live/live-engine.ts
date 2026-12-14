import type { Holding } from '@/features/live/live-types'
import type { Position } from '@/features/pnl/pnl-engine'

// Unrealized profit and loss on what the wallet holds now, and a plain-language
// line on what moved each token, from CoinGecko's live on-chain numbers.

export type LiveRow = Holding & {
  // What the held tokens cost, when the history covers them.
  cost: number | null
  unrealized: number | null
}

export type LiveSummary = { value: number; unrealized: number; covered: number; rows: LiveRow[] }

export function withUnrealized(holdings: Holding[], positions: Position[]): LiveSummary {
  const byMint = new Map(positions.map((p) => [p.mint, p]))
  const rows = holdings.map((h) => {
    const p = byMint.get(h.mint)
    // Cost per token from the history, applied to what is held now. Tokens beyond
    // what the history accounts for (airdrops, older buys) have no known cost.
    const covered = p && p.cost !== null && p.amount > 0 && h.amount <= p.amount * 1.001
    const cost = covered ? (p.cost! / p.amount) * h.amount : null
    const unrealized = cost === null || h.valueUsd === null ? null : h.valueUsd - cost
    return { ...h, cost, unrealized }
  })
  return {
    value: rows.reduce((s, r) => s + (r.valueUsd ?? 0), 0),
    unrealized: rows.reduce((s, r) => s + (r.unrealized ?? 0), 0),
    covered: rows.filter((r) => r.unrealized !== null).length,
    rows,
  }
}

const pct = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n) < 10 ? Math.abs(n).toFixed(1) : Math.round(Math.abs(n))}%`
const usdShort = (n: number) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${Math.round(n)}`

// The facts behind a token's move, most telling first.
export function whatMoved(h: Holding): string[] {
  const lines: string[] = []
  if (h.change1h !== null && Math.abs(h.change1h) >= 3) lines.push(`${pct(h.change1h)} in the last hour`)
  if (h.change24h !== null && Math.abs(h.change24h) >= 1) lines.push(`${pct(h.change24h)} in 24h`)
  if (h.volume1h !== null && h.volume24h && h.volume24h > 1000) {
    const pace = (h.volume1h * 24) / h.volume24h
    if (pace >= 2) lines.push(`trading at ${pace.toFixed(1)}× its daily pace`)
    else if (pace <= 0.3) lines.push('trading has gone quiet')
  }
  const buyers = h.buyers1h ?? 0
  const sellers = h.sellers1h ?? 0
  if (buyers + sellers >= 10) {
    if (sellers >= buyers * 1.5) lines.push(`${sellers} sellers vs ${buyers} buyers this hour`)
    else if (buyers >= sellers * 1.5) lines.push(`${buyers} buyers vs ${sellers} sellers this hour`)
  }
  if (h.liquidityUsd !== null && h.liquidityUsd < 50_000) lines.push(`thin liquidity (${usdShort(h.liquidityUsd)})`)
  return lines
}

// Whether a holding moved enough to tell the user: the 24h change passes the
// threshold, or the last hour alone moved half of it.
export function movedEnough(h: Holding, thresholdPct: number): boolean {
  if ((h.valueUsd ?? 0) < 1) return false
  return Math.abs(h.change24h ?? 0) >= thresholdPct || Math.abs(h.change1h ?? 0) >= thresholdPct / 2
}
