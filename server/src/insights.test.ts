import { createHash } from 'node:crypto'
import { generateKeyPair, getAddressFromPublicKey, getBase58Decoder, signBytes } from '@solana/kit'
import { describe, expect, it } from 'vitest'
import { canonical, prompt, verifyReceipt } from './insights.js'

async function signed(body: Record<string, unknown>) {
  const keys = await generateKeyPair()
  const signer = await getAddressFromPublicKey(keys.publicKey)
  const full = { ...body, signer }
  const digest = new Uint8Array(createHash('sha256').update(canonical(full)).digest())
  const signature = getBase58Decoder().decode(await signBytes(keys.privateKey, digest))
  return { ...full, signature } as unknown as Parameters<typeof verifyReceipt>[0]
}

const BODY = {
  v: 1,
  id: 'rcpt_1',
  providerId: 'kora',
  model: 'llama-3.3-70b',
  requestHash: 'aa',
  responseHash: 'bb',
  promptTokens: 10,
  completionTokens: 20,
  priceMicroUsd: 3000,
  paymentRef: null,
  timestamp: 1,
}

describe('canonical', () => {
  it('sorts keys and drops undefined, like Rachma', () => {
    expect(canonical({ b: 1, a: [2, { d: undefined, c: 'x' }] })).toBe('{"a":[2,{"c":"x"}],"b":1}')
  })
})

describe('verifyReceipt', () => {
  it('accepts a receipt signed by its provider', async () => {
    expect(await verifyReceipt(await signed(BODY))).toBe(true)
  })

  it('rejects a receipt changed after signing', async () => {
    const receipt = await signed(BODY)
    expect(await verifyReceipt({ ...receipt, priceMicroUsd: 1 })).toBe(false)
  })

  it('rejects a bad signature without throwing', async () => {
    const receipt = await signed(BODY)
    expect(await verifyReceipt({ ...receipt, signature: 'not-base58-0OIl' })).toBe(false)
  })
})

describe('prompt', () => {
  it('lists the summary in plain lines', () => {
    const text = prompt({
      year: 2026,
      net: -42.5,
      winRate: 0.25,
      sales: 4,
      byReason: [{ reason: 'FOMO', pnl: -60, sales: 3, wins: 0 }],
      tokens: [{ symbol: 'BONK', pnl: 17.5, sales: 1 }],
    })
    expect(text).toContain('Realized profit and loss: -$42.50 over 4 sales.')
    expect(text).toContain('- FOMO: -$60.00 over 3 sales, 0 won')
    expect(text).toContain('Win rate: 25%.')
  })
})
