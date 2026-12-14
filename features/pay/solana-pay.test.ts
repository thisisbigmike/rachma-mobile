import { describe, expect, it } from 'vitest'
import { parsePayRequest, usdcToRaw, USDC_MINT } from './solana-pay'

const M = '51LXiVYHmgdgVL6g7cBdDXGLWa6pmZaT7XX2DXcoTCHp'
const R = '7x2mS1A5gTQa9yHcR6sXkUuWbNPLVwq1pJHn5pDc3vZf'

describe('usdcToRaw', () => {
  it('converts exactly', () => {
    expect(usdcToRaw('3.61716')).toBe('3617160')
    expect(usdcToRaw('10')).toBe('10000000')
    expect(usdcToRaw('0.000001')).toBe('1')
  })
  it('rejects bad amounts', () => {
    expect(usdcToRaw('0')).toBeNull()
    expect(usdcToRaw('1.1234567')).toBeNull()
    expect(usdcToRaw('-1')).toBeNull()
    expect(usdcToRaw('abc')).toBeNull()
  })
})

describe('parsePayRequest', () => {
  it('reads a USDC transfer request', () => {
    const r = parsePayRequest(`solana:${M}?amount=3.61716&spl-token=${USDC_MINT}&reference=${R}&label=Mama%20Put&message=%E2%82%A65%2C000`)
    expect(r).toEqual({ merchant: M, usdc: '3.61716', usdcRaw: '3617160', reference: R, label: 'Mama Put', message: '₦5,000' })
  })
  it('refuses anything else', () => {
    expect(parsePayRequest('https://example.com')).toHaveProperty('error')
    expect(parsePayRequest(`solana:https://evil.example/tx`)).toHaveProperty('error')
    expect(parsePayRequest(`solana:${M}?amount=1&reference=${R}`)).toHaveProperty('error')
    expect(parsePayRequest(`solana:${M}?spl-token=${USDC_MINT}&reference=${R}`)).toHaveProperty('error')
    expect(parsePayRequest(`solana:${M}?amount=1&spl-token=${USDC_MINT}`)).toHaveProperty('error')
  })
})
