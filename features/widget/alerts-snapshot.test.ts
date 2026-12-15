import { describe, expect, it } from 'vitest'
import type { Reading, WatchItem } from '@/features/watch/watch-store'
import { alertsOf, toNearestLine } from './alerts-snapshot'

const item: WatchItem = { mint: 'm', symbol: 'BONK', image: null, priceAbove: 0.000024, priceBelow: 0.000016 }
const reading: Reading = { mint: 'm', symbol: 'BONK', image: null, priceUsd: 0.00002, liquidityUsd: 9000, change24h: -3.25, topHolderPct: null }

describe('toNearestLine', () => {
  it('names the closer line and the move to it', () => {
    expect(toNearestLine(item, 0.00002)).toBe('↑ 20% to $0.0000240')
    expect(toNearestLine(item, 0.0000168)).toBe('↓ 4.8% to $0.0000160')
  })
  it('says when a line is already crossed', () => {
    expect(toNearestLine(item, 0.00003)).toBe('Crossed $0.0000240')
  })
  it('falls back for alerts with no price line', () => {
    expect(toNearestLine({ mint: 'x', symbol: 'X', image: null, liquidityBelow: 1000 }, 1)).toBe('Watching pools')
    expect(toNearestLine(item, null)).toBe('')
  })
})

describe('alertsOf', () => {
  it('shows up to three tokens with price and move', () => {
    const s = alertsOf([item, { ...item, mint: 'a' }, { ...item, mint: 'b' }, { ...item, mint: 'c' }], [reading], 5)
    expect(s.count).toBe(4)
    expect(s.rows).toHaveLength(3)
    expect(s.rows[0]).toEqual({ symbol: 'BONK', price: '$0.0000200', change: '−3.3%', up: false, toLine: '↑ 20% to $0.0000240' })
    expect(s.rows[1].price).toBe('—')
  })
})
