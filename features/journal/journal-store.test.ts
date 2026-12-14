import { describe, expect, it } from 'vitest'
import type { HistoryEvent } from '@/features/history/history-types'
import { buysIn } from '@/features/journal/journal-store'

const SOL = 'So11111111111111111111111111111111111111112'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const ev = (
  signature: string,
  timestamp: number,
  kind: HistoryEvent['kind'],
  legs: [string, number][],
): HistoryEvent => ({
  signature,
  timestamp,
  source: 'J',
  kind,
  legs: legs.map(([mint, amount]) => ({ mint, amount, usd: 10, priceFrom: 'market' })),
})

describe('buysIn', () => {
  it('lists swaps into tokens, newest first, and skips swaps into SOL or stablecoins', () => {
    const buys = buysIn([
      ev('a', 1, 'trade', [
        [SOL, -1],
        [BONK, 100],
      ]),
      ev('b', 2, 'trade', [
        [BONK, -100],
        [USDC, 10],
      ]),
      ev('c', 3, 'received', [[BONK, 5]]),
      ev('d', 4, 'trade', [
        [USDC, -10],
        [BONK, 90],
      ]),
    ])
    expect(buys.map((b) => b.signature)).toEqual(['d', 'a'])
    expect(buys[0]).toMatchObject({ mint: BONK, amount: 90 })
  })
})
