import { describe, expect, it } from 'vitest'
import { biggestHolderPct } from './watch.js'

describe('biggestHolderPct', () => {
  it('takes the biggest unlabeled holder, skipping pools and exchanges', () => {
    expect(
      biggestHolderPct([
        { label: 'Raydium pool', percentage: '31.2' },
        { label: null, percentage: '4.5' },
        { percentage: '12.25' },
      ]),
    ).toBe(12.25)
    expect(biggestHolderPct([{ label: 'Binance', percentage: '9' }])).toBeNull()
  })
})
