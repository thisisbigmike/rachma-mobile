import { describe, expect, it } from 'vitest'
import { movedEnough, whatMoved, withUnrealized } from '@/features/live/live-engine'
import type { Holding } from '@/features/live/live-types'

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const holding = (over: Partial<Holding> = {}): Holding => ({
  mint: BONK,
  symbol: 'BONK',
  name: 'Bonk',
  image: null,
  amount: 500,
  priceUsd: 0.2,
  valueUsd: 100,
  liquidityUsd: 2_000_000,
  change1h: 0,
  change24h: 0,
  volume1h: 1000,
  volume24h: 24_000,
  buyers1h: 5,
  sellers1h: 5,
  ...over,
})

describe('live', () => {
  it('works out unrealized profit from the cost of what is still held', () => {
    const s = withUnrealized([holding()], [{ mint: BONK, amount: 1000, cost: 120, buys: [] }])
    expect(s.rows[0]).toMatchObject({ cost: 60, unrealized: 40 })
    expect(s).toMatchObject({ value: 100, unrealized: 40, covered: 1 })
  })

  it('leaves the cost unknown when the wallet holds more than its history explains', () => {
    const s = withUnrealized(
      [holding({ amount: 2000, valueUsd: 400 })],
      [{ mint: BONK, amount: 1000, cost: 120, buys: [] }],
    )
    expect(s.rows[0].unrealized).toBeNull()
    expect(s.covered).toBe(0)
  })

  it('explains a move in plain words', () => {
    const lines = whatMoved(
      holding({ change1h: -8.2, change24h: -21, volume1h: 4000, buyers1h: 4, sellers1h: 31, liquidityUsd: 30_000 }),
    )
    expect(lines).toEqual([
      '−8.2% in the last hour',
      '−21% in 24h',
      'trading at 4.0× its daily pace',
      '31 sellers vs 4 buyers this hour',
      'thin liquidity ($30.0K)',
    ])
  })

  it('alerts on big moves only, and never for dust', () => {
    expect(movedEnough(holding({ change24h: 12 }), 10)).toBe(true)
    expect(movedEnough(holding({ change1h: 6 }), 10)).toBe(true)
    expect(movedEnough(holding({ change24h: 4 }), 10)).toBe(false)
    expect(movedEnough(holding({ change24h: 50, valueUsd: 0.5 }), 10)).toBe(false)
  })
})
