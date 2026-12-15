import { describe, expect, it } from 'vitest'
import type { LedgerEntry } from '@/features/pay/ledger'
import { salesOf } from './sales-snapshot'

const now = new Date(2026, 11, 15, 14, 0)
const at = (h: number) => new Date(2026, 11, 15, h, 30).getTime()
const sale = (over: Partial<LedgerEntry>): LedgerEntry => ({
  reference: 'r',
  side: 'received',
  status: 'paid',
  fiat: 'ngn',
  fiatAmount: 5000,
  priceText: null,
  usdc: '3.32',
  label: null,
  counterparty: null,
  paidWith: null,
  rate: null,
  signature: 's',
  createdAt: at(9),
  paidAt: at(9),
  ...over,
})

describe('salesOf', () => {
  it('leads with today’s local money and counts paid sales', () => {
    const s = salesOf(
      [
        sale({ reference: 'a', paidAt: at(12) }),
        sale({ reference: 'b', fiatAmount: 500, usdc: '0.33' }),
        sale({ reference: 'c', status: 'waiting', paidAt: null }),
        sale({ reference: 'd', paidAt: new Date(2026, 11, 14, 20).getTime() }),
        sale({ reference: 'e', side: 'paid' }),
      ],
      now,
    )
    expect(s.count).toBe(2)
    expect(s.headline).toBe('₦5,500')
    expect(s.subline).toBe('3.65 USDC received')
    expect(s.last).toMatch(/^Last: ₦5,000 at 12:30/)
  })

  it('shows USDC when there are no sales today', () => {
    const s = salesOf([], now)
    expect(s.headline).toBe('0.00 USDC')
    expect(s.subline).toBe('No sales yet today')
    expect(s.last).toBe('')
  })
})
