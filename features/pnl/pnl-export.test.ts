import { describe, expect, it } from 'vitest'
import type { History } from '@/features/history/history-types'
import { toCsv, toHtml } from '@/features/pnl/pnl-export'

const SOL = 'So11111111111111111111111111111111111111112'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const history: History = {
  address: 'Wa11et',
  fetchedAt: '2026-12-09T00:00:00Z',
  truncated: false,
  skippedMints: [],
  tokens: { [SOL]: { symbol: 'SOL', name: 'Solana', image: null } },
  events: [
    {
      signature: 'a',
      timestamp: Date.parse('2026-01-01') / 1000,
      source: 'J',
      kind: 'trade',
      legs: [
        { mint: SOL, amount: -1, usd: 100, priceFrom: 'market' },
        { mint: BONK, amount: 1000, usd: 100, priceFrom: 'implied' },
      ],
    },
    {
      signature: 'b',
      timestamp: Date.parse('2026-02-01') / 1000,
      source: 'J',
      kind: 'trade',
      legs: [
        { mint: BONK, amount: -1000, usd: 160, priceFrom: 'implied' },
        { mint: SOL, amount: 1, usd: 160, priceFrom: 'market' },
      ],
    },
    {
      signature: 'c',
      timestamp: Date.parse('2025-02-01') / 1000,
      source: 'J',
      kind: 'received',
      legs: [{ mint: SOL, amount: 1, usd: 90, priceFrom: 'market' }],
    },
  ],
}

describe('exports', () => {
  it('writes one CSV row per balance change in the year, with profit or loss on sales', () => {
    const lines = toCsv(history, 2026).trim().split('\n')
    expect(lines).toHaveLength(5)
    expect(lines[3]).toContain(`Swap,DezX…B263,${BONK},-1000,160.00,implied,100.00,60.00`)
  })

  it('puts the totals and the record hash in the PDF page', () => {
    const html = toHtml(history, 2026, 'abc123')
    expect(html).toContain('2026 trading report')
    expect(html).toContain('+$70.00')
    expect(html).toContain('abc123')
  })
})
