import { describe, expect, it } from 'vitest'
import type { HistoryEvent, Leg } from '@/features/history/history-types'
import { monthlyPnl, pnlByReason, summarize, winRate, yearsIn } from '@/features/pnl/pnl-engine'

const SOL = 'So11111111111111111111111111111111111111112'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const at = (iso: string) => Date.parse(iso) / 1000
const leg = (mint: string, amount: number, usd: number | null): Leg => ({
  mint,
  amount,
  usd,
  priceFrom: usd === null ? null : 'market',
})
let n = 0
const ev = (iso: string, kind: HistoryEvent['kind'], ...legs: Leg[]): HistoryEvent => ({
  signature: `sig${n++}`,
  timestamp: at(iso),
  source: 'TEST',
  kind,
  legs,
})

describe('summarize', () => {
  it('works out profit with first-in, first-out cost from an earlier year', () => {
    const events = [
      ev('2025-03-01', 'trade', leg(SOL, -1, 100), leg(BONK, 1000, 100)),
      ev('2025-06-01', 'trade', leg(SOL, -1, 300), leg(BONK, 1000, 300)),
      ev('2026-02-01', 'trade', leg(BONK, -1500, 600), leg(SOL, 3, 600)),
    ]
    const s = summarize(events, 2026)
    // 1000 at 0.1 + 500 at 0.3 = 250 cost.
    expect(s.sales).toHaveLength(1)
    expect(s.sales[0]).toMatchObject({ mint: BONK, proceeds: 600, cost: 250, pnl: 350 })
    expect(s).toMatchObject({ profit: 350, loss: 0, net: 350, incomplete: 0 })
  })

  it('counts SOL spent in a swap as a sale of SOL', () => {
    const events = [
      ev('2026-01-01', 'received', leg(SOL, 2, 200)),
      ev('2026-05-01', 'trade', leg(SOL, -2, 150), leg(BONK, 10, 150)),
    ]
    const s = summarize(events, 2026)
    expect(s.sales[0]).toMatchObject({ mint: SOL, pnl: -50 })
    expect(s.loss).toBe(-50)
  })

  it('marks a sale incomplete when the tokens arrived before the history starts', () => {
    const s = summarize([ev('2026-04-01', 'trade', leg(BONK, -100, 50), leg(SOL, 0.5, 50))], 2026)
    expect(s.sales[0].pnl).toBeNull()
    expect(s.incomplete).toBe(1)
    expect(s.net).toBe(0)
  })

  it('moves tokens on transfers without realizing anything', () => {
    const buy = ev('2026-01-01', 'trade', leg(SOL, -1, 100), leg(BONK, 100, 100))
    const send = ev('2026-03-01', 'sent', leg(BONK, -50, 40))
    const sell = ev('2026-04-01', 'trade', leg(BONK, -50, 80), leg(SOL, 0.5, 80))
    const s = summarize([buy, send, sell], 2026)
    expect(s.sales.filter((x) => x.mint === BONK)).toEqual([expect.objectContaining({ cost: 50, pnl: 30 })])
  })

  it('lists years newest first and counts unpriced changes', () => {
    const events = [ev('2025-01-02', 'received', leg(BONK, 1, null)), ev('2026-01-02', 'received', leg(BONK, 1, null))]
    expect(yearsIn(events)).toEqual([2026, 2025])
    expect(summarize(events, 2026).unpriced).toBe(1)
  })

  it('totals profit and loss by month and works out the win rate', () => {
    const events = [
      ev('2026-01-05', 'trade', leg(SOL, -1, 100), leg(BONK, 100, 100)),
      ev('2026-03-10', 'trade', leg(BONK, -50, 80), leg(SOL, 0.5, 80)),
      ev('2026-03-20', 'trade', leg(BONK, -50, 30), leg(SOL, 0.2, 30)),
    ]
    const s = summarize(events, 2026)
    const months = monthlyPnl(s.sales)
    expect(months[2]).toBe(10)
    expect(months.filter((m) => m !== 0)).toEqual([10])
    expect(winRate(s.sales)).toBe(0.5)
    expect(winRate([])).toBeNull()
  })

  it('keeps what is still held, with its cost, as positions', () => {
    const buy = ev('2026-01-01', 'trade', leg(SOL, -1, 100), leg(BONK, 1000, 100))
    const sell = ev('2026-02-01', 'trade', leg(BONK, -400, 60), leg(SOL, 0.4, 60))
    const s = summarize([buy, sell], 2026)
    expect(s.positions.find((p) => p.mint === BONK)).toEqual({
      mint: BONK,
      amount: 600,
      cost: 60,
      buys: [buy.signature],
    })
  })

  it('splits profit and loss by the reason the user bought', () => {
    const chart = ev('2026-01-01', 'trade', leg(SOL, -1, 100), leg(BONK, 100, 100))
    const fomo = ev('2026-01-02', 'trade', leg(SOL, -1, 100), leg(BONK, 100, 100))
    // Sells all 200 for 150: the chart buy and the FOMO buy each lose 25.
    const sell = ev('2026-02-01', 'trade', leg(BONK, -200, 150), leg(SOL, 1.5, 150))
    const s = summarize([chart, fomo, sell], 2026)
    const byReason = pnlByReason(s.sales, {
      [chart.signature]: { reason: 'Chart', at: 0 },
      [fomo.signature]: { reason: 'FOMO', at: 0 },
    })
    expect(byReason.filter((r) => r.reason !== 'Untagged')).toEqual([
      { reason: 'Chart', pnl: -25, sales: 1, wins: 0 },
      { reason: 'FOMO', pnl: -25, sales: 1, wins: 0 },
    ])
  })
})
