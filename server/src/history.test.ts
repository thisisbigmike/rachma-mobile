import { describe, expect, it } from 'vitest'
import { SOL_MINT, type PriceSeries } from './coingecko.js'
import type { HeliusTx } from './helius.js'
import { priceAt, priceEvent, toEvent } from './history.js'

const W = 'Wa11et1111111111111111111111111111111111111'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

function tx(partial: Partial<HeliusTx>): HeliusTx {
  return {
    signature: 'sig',
    timestamp: 1_000_000,
    type: 'SWAP',
    source: 'JUPITER',
    fee: 5000,
    feePayer: W,
    transactionError: null,
    accountData: [],
    ...partial,
  }
}

const tokenChange = (mint: string, raw: string, decimals: number, userAccount = W) => ({
  userAccount,
  mint,
  rawTokenAmount: { tokenAmount: raw, decimals },
})

describe('toEvent', () => {
  it('reads a swap as SOL out and token in, without the fee or rent', () => {
    const e = toEvent(
      tx({
        accountData: [
          { account: W, nativeBalanceChange: -1_000_005_000 - 2_039_280, tokenBalanceChanges: [] },
          { account: 'ata', nativeBalanceChange: 2_039_280, tokenBalanceChanges: [tokenChange(BONK, '5000000000', 5)] },
        ],
      }),
      W,
    )
    expect(e?.kind).toBe('trade')
    expect(e?.legs).toEqual([
      { mint: SOL_MINT, amount: -1.00203928 },
      { mint: BONK, amount: 50000 },
    ])
  })

  it('drops rent-sized SOL next to a token change', () => {
    const e = toEvent(
      tx({
        type: 'TRANSFER',
        accountData: [
          { account: W, nativeBalanceChange: -2_044_280, tokenBalanceChanges: [] },
          { account: 'ata', nativeBalanceChange: 0, tokenBalanceChanges: [tokenChange(USDC, '-25000000', 6)] },
        ],
      }),
      W,
    )
    expect(e).toMatchObject({ kind: 'sent', legs: [{ mint: USDC, amount: -25 }] })
  })

  it('keeps a small SOL side when Helius says the transaction is a swap', () => {
    const e = toEvent(
      tx({
        type: 'SWAP',
        accountData: [
          { account: W, nativeBalanceChange: -1_005_000, tokenBalanceChanges: [] },
          { account: 'ata', nativeBalanceChange: 0, tokenBalanceChanges: [tokenChange(USDC, '200000', 6)] },
        ],
      }),
      W,
    )
    expect(e).toMatchObject({
      kind: 'trade',
      legs: [
        { mint: SOL_MINT, amount: -0.001 },
        { mint: USDC, amount: 0.2 },
      ],
    })
  })

  it("ignores other wallets' changes, failed transactions and fee-only transactions", () => {
    expect(
      toEvent(
        tx({
          accountData: [
            { account: 'ata', nativeBalanceChange: 0, tokenBalanceChanges: [tokenChange(BONK, '5', 0, 'someone')] },
          ],
        }),
        W,
      ),
    ).toBeNull()
    expect(
      toEvent(
        tx({
          transactionError: { x: 1 },
          accountData: [{ account: W, nativeBalanceChange: 5, tokenBalanceChanges: [] }],
        }),
        W,
      ),
    ).toBeNull()
    expect(
      toEvent(tx({ accountData: [{ account: W, nativeBalanceChange: -5000, tokenBalanceChanges: [] }] }), W),
    ).toBeNull()
  })

  it('treats an incoming transfer paid for by someone else as received', () => {
    const e = toEvent(
      tx({
        feePayer: 'other',
        accountData: [{ account: W, nativeBalanceChange: 2_000_000_000, tokenBalanceChanges: [] }],
      }),
      W,
    )
    expect(e).toMatchObject({ kind: 'received', legs: [{ mint: SOL_MINT, amount: 2 }] })
  })
})

const hourly = (from: number, prices: number[]): PriceSeries => ({
  points: prices.map((p, i) => [from + i * 3600, p]),
  stepS: 3600,
  from: 'market',
})

describe('pricing', () => {
  it('uses the nearest point and refuses one too far away', () => {
    const s = hourly(0, [10, 20, 30])
    expect(priceAt(s, 3700)).toBe(20)
    expect(priceAt(s, 7200 + 3600 * 3)).toBeNull()
  })

  it('values the unpriced side of a trade from the SOL side', () => {
    const series = new Map([[SOL_MINT, hourly(0, [100])]])
    const e = priceEvent(
      {
        signature: 's',
        timestamp: 0,
        source: 'J',
        kind: 'trade',
        legs: [
          { mint: SOL_MINT, amount: -2 },
          { mint: BONK, amount: 1e6 },
        ],
      },
      series,
    )
    expect(e.legs).toEqual([
      { mint: SOL_MINT, amount: -2, usd: 200, priceFrom: 'market' },
      { mint: BONK, amount: 1e6, usd: 200, priceFrom: 'implied' },
    ])
  })

  it('prefers the SOL side when both sides have a price', () => {
    const series = new Map([
      [SOL_MINT, hourly(0, [100])],
      [BONK, { points: [[0, 0.0005]], stepS: 86_400, from: 'pool' } as PriceSeries],
    ])
    const e = priceEvent(
      {
        signature: 's',
        timestamp: 0,
        source: 'J',
        kind: 'trade',
        legs: [
          { mint: BONK, amount: -1e6 },
          { mint: SOL_MINT, amount: 4 },
        ],
      },
      series,
    )
    expect(e.legs.map((l) => [l.usd, l.priceFrom])).toEqual([
      [400, 'implied'],
      [400, 'market'],
    ])
  })
})
