import { describe, expect, it } from 'vitest'
import { isExpired, ledgerCsv, loadLedger, markPaid, recordEntry, totals, WAIT_MS, type LedgerEntry } from './ledger'

const entry = (over: Partial<LedgerEntry>): LedgerEntry => ({
  reference: 'ref1',
  side: 'received',
  status: 'paid',
  fiat: 'ngn',
  fiatAmount: 5000,
  priceText: null,
  usdc: '3.323916',
  label: 'Mama Put',
  counterparty: null,
  paidWith: null,
  rate: 1504.25,
  signature: 'sig1',
  createdAt: 1_000,
  paidAt: 2_000,
  ...over,
})

describe('ledger store', () => {
  it('records a charge, then marks it paid once', async () => {
    await recordEntry('w1', entry({ status: 'waiting', signature: null, paidAt: null }))
    const paid = await markPaid('w1', 'ref1', 'sigA')
    expect(paid?.status).toBe('paid')
    expect(paid?.signature).toBe('sigA')
    const again = await markPaid('w1', 'ref1', 'sigB')
    expect(again?.signature).toBe('sigA')
    expect(await loadLedger('w1')).toHaveLength(1)
  })

  it('keeps one entry per reference and wallet', async () => {
    await recordEntry('w2', entry({ reference: 'a' }))
    await recordEntry('w2', entry({ reference: 'a', label: 'Changed' }))
    await recordEntry('w2', entry({ reference: 'b' }))
    const list = await loadLedger('w2')
    expect(list.map((e) => e.reference).sort()).toEqual(['a', 'b'])
    expect(list.find((e) => e.reference === 'a')?.label).toBe('Changed')
    expect(await loadLedger('w3')).toEqual([])
  })

  it('returns null for an unknown charge', async () => {
    expect(await markPaid('w4', 'nope', 'sig')).toBeNull()
  })
})

describe('totals', () => {
  const list = [
    entry({ reference: 'a', fiatAmount: 5000, usdc: '3.3' }),
    entry({ reference: 'b', fiatAmount: 1000, usdc: '0.7', paidAt: 500 }),
    entry({ reference: 'c', status: 'waiting', paidAt: null }),
    entry({ reference: 'd', side: 'paid', fiat: null, fiatAmount: null, usdc: '2' }),
    entry({ reference: 'e', fiat: 'kes', fiatAmount: 300, usdc: '2.3' }),
  ]

  it('adds paid entries on one side, by currency', () => {
    const t = totals(list, 'received')
    expect(t.count).toBe(3)
    expect(t.usdc).toBeCloseTo(6.3)
    expect(t.fiat).toEqual({ ngn: 6000, kes: 300 })
    expect(totals(list, 'paid').usdc).toBe(2)
  })

  it('counts only entries paid since a time', () => {
    expect(totals(list, 'received', 1_000).count).toBe(2)
  })
})

describe('expiry and CSV', () => {
  it('expires a charge left waiting for a day', () => {
    expect(isExpired(entry({ status: 'waiting', createdAt: 0 }), WAIT_MS + 1)).toBe(true)
    expect(isExpired(entry({ status: 'waiting', createdAt: 0 }), 10)).toBe(false)
    expect(isExpired(entry({ createdAt: 0 }), WAIT_MS + 1)).toBe(false)
  })

  it('writes one row per entry, quoting commas', () => {
    const csv = ledgerCsv([entry({ label: 'Mama Put, Yaba' })])
    const [head, row] = csv.trim().split('\n')
    expect(head.split(',')[0]).toBe('date')
    expect(row).toContain('"Mama Put, Yaba"')
    expect(row).toContain('NGN')
    expect(row).toContain('3.323916')
  })
})
