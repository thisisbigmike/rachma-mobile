import { describe, expect, it } from 'vitest'
import { formatFiat, formatUsdc, liquidityWarning, memoFor, solanaPayUrl, toUsdcRaw, USDC_MINT } from './pay.js'

describe('toUsdcRaw', () => {
  it('converts local money to micro-USDC, rounding up', () => {
    // ₦5,000 at ₦1,500 per USDC is 3.333334 USDC: never short by a micro-unit.
    expect(toUsdcRaw(5000, 1500)).toBe(3_333_334n)
    expect(toUsdcRaw(10, 1)).toBe(10_000_000n)
  })
})

describe('formatUsdc', () => {
  it('prints micro-USDC without trailing zeros', () => {
    expect(formatUsdc(3_333_334n)).toBe('3.333334')
    expect(formatUsdc(10_000_000n)).toBe('10')
    expect(formatUsdc(500_000n)).toBe('0.5')
  })
})

describe('solanaPayUrl', () => {
  it('builds a Solana Pay transfer request in USDC', () => {
    const url = solanaPayUrl({
      merchant: '51LXiVYHmgdgVL6g7cBdDXGLWa6pmZaT7XX2DXcoTCHp',
      usdc: '3.333334',
      reference: '7x2mS1A5gTQa9yHcR6sXkUuWbNPLVwq1pJHn5pDc3vZf',
      label: 'Mama Put',
      message: '₦5,000',
    })
    expect(url.startsWith('solana:51LXiVYHmgdgVL6g7cBdDXGLWa6pmZaT7XX2DXcoTCHp?')).toBe(true)
    const q = new URLSearchParams(url.split('?')[1])
    expect(q.get('amount')).toBe('3.333334')
    expect(q.get('spl-token')).toBe(USDC_MINT)
    expect(q.get('label')).toBe('Mama Put')
    expect(q.get('message')).toBe('₦5,000')
    expect(url).not.toContain('+')
  })
})

describe('liquidityWarning', () => {
  it('passes a deep pool and a small payment', () => {
    expect(liquidityWarning(5, 2_000_000, 0.1)).toBeNull()
  })
  it('flags price impact, thin pools, big payments and missing data', () => {
    expect(liquidityWarning(5, 2_000_000, 3.4)).toMatch(/moves its price about 3.4%/)
    expect(liquidityWarning(5, 8_000, 0.1)).toMatch(/Thin market/)
    expect(liquidityWarning(500, 30_000, 0.5)).toMatch(/large next to/)
    expect(liquidityWarning(5, null, 0.1)).toMatch(/no pool data/)
  })
})

describe('formatFiat and memoFor', () => {
  it('formats local money and names the charge', () => {
    expect(formatFiat('ngn', 5000)).toBe('₦5,000')
    expect(formatFiat('kes', 250.5)).toBe('KSh 250.5')
    expect(memoFor('abc')).toBe('rachma:pay:abc')
  })
})
