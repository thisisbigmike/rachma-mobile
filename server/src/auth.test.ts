import { generateKeyPairSigner } from '@solana/kit'
import { beforeAll, describe, expect, it } from 'vitest'
import { checkNonce, issueNonce, issueSession, readSession, verifySignIn } from './auth.js'

beforeAll(() => {
  process.env.SESSION_SECRET = 'test-secret'
})

const message = (domain: string, address: string, nonce: string) =>
  `${domain} wants you to sign in with your Solana account:\n${address}\n\nSign in to Tally\n\nNonce: ${nonce}\nIssued At: 2026-12-09T00:00:00Z`

describe('sign-in', () => {
  it('issues nonces and sessions that check out, and rejects tampering', () => {
    const nonce = issueNonce()
    expect(nonce).toMatch(/^[0-9a-f]{72}$/)
    expect(checkNonce(nonce)).toBe(true)
    expect(checkNonce(nonce.slice(0, -1) + (nonce.endsWith('0') ? '1' : '0'))).toBe(false)

    const addr = 'So11111111111111111111111111111111111111112'
    const token = issueSession(addr)
    expect(readSession(token)).toBe(addr)
    expect(readSession(token.replace(addr, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'))).toBeNull()
    expect(readSession(undefined)).toBeNull()
  })

  it("accepts a wallet's real signature and rejects the wrong domain or signer", async () => {
    const signer = await generateKeyPairSigner()
    const other = await generateKeyPairSigner()
    const nonce = issueNonce()
    const bytes = new TextEncoder().encode(message('api.example.com', signer.address, nonce))
    const [signed] = await signer.signMessages([{ content: bytes, signatures: {} }])
    const signature = signed[signer.address]

    expect(await verifySignIn({ address: signer.address, signedMessage: bytes, signature }, 'api.example.com')).toEqual(
      { address: signer.address },
    )
    expect(
      await verifySignIn({ address: signer.address, signedMessage: bytes, signature }, 'api.example.com:8787'),
    ).toEqual({
      address: signer.address,
    })
    expect(await verifySignIn({ address: signer.address, signedMessage: bytes, signature }, 'evil.com')).toHaveProperty(
      'error',
    )
    const [forged] = await other.signMessages([{ content: bytes, signatures: {} }])
    expect(
      await verifySignIn(
        { address: signer.address, signedMessage: bytes, signature: forged[other.address] },
        'api.example.com',
      ),
    ).toHaveProperty('error')
  })
})
