import { describe, expect, it } from 'vitest'
import { crossed, due, REPEAT_MS, type Reading, type WatchItem } from './watch-store'

const reading: Reading = { mint: 'm', symbol: 'BONK', image: null, priceUsd: 0.00002, liquidityUsd: 8000, change24h: 3, topHolderPct: 14 }

describe('crossed', () => {
  it('fires each rule whose line is crossed', () => {
    const item: WatchItem = { mint: 'm', symbol: 'BONK', image: null, priceAbove: 0.00001, priceBelow: 0.000001, liquidityBelow: 10000, holderAbove: 10 }
    expect(crossed(item, reading).map((c) => c.rule)).toEqual(['priceAbove', 'liquidityBelow', 'holderAbove'])
    expect(crossed(item, reading)[0].title).toBe('BONK is above $0.0000100')
  })
  it('ignores missing data and unset rules', () => {
    expect(crossed({ mint: 'm', symbol: 'X', image: null, priceBelow: 1 }, { ...reading, priceUsd: null })).toEqual([])
    expect(crossed({ mint: 'm', symbol: 'X', image: null }, reading)).toEqual([])
  })
})

describe('due', () => {
  it('waits six hours before the same rule notifies again', () => {
    const now = 1_000_000_000_000
    const item: WatchItem = { mint: 'm', symbol: 'BONK', image: null, priceAbove: 0.00001, fired: { priceAbove: now - 1000 } }
    expect(due(item, reading, now)).toEqual([])
    expect(due(item, reading, now + REPEAT_MS)).toHaveLength(1)
  })
})
