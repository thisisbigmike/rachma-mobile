import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { getPublicKeyFromAddress, isAddress, verifySignature, type SignatureBytes } from '@solana/kit'
import { sessionSecret } from './config.js'

// Sign-in with Solana, without a database. The nonce and the session token each
// carry their own expiry and an HMAC, so the server only needs its secret to
// check them.

const NONCE_TTL_S = 10 * 60
const SESSION_TTL_S = 7 * 24 * 60 * 60

const mac = (purpose: string, value: string) =>
  createHmac('sha256', sessionSecret()).update(`${purpose}:${value}`).digest('hex').slice(0, 32)

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

const nowS = () => Math.floor(Date.now() / 1000)

// Letters and digits only, as Sign-in with Solana requires: 32 random hex
// characters, the expiry as 8 hex characters, then the HMAC.
export function issueNonce(): string {
  const body = randomBytes(16).toString('hex') + (nowS() + NONCE_TTL_S).toString(16).padStart(8, '0')
  return body + mac('nonce', body)
}

export function checkNonce(nonce: string): boolean {
  if (!/^[0-9a-f]{72}$/.test(nonce)) return false
  const body = nonce.slice(0, 40)
  return sameText(nonce.slice(40), mac('nonce', body)) && parseInt(body.slice(32), 16) > nowS()
}

export function issueSession(address: string): string {
  const body = `${address}.${nowS() + SESSION_TTL_S}`
  return `${body}.${mac('session', body)}`
}

// The wallet address a session token belongs to, or null if it is forged or expired.
export function readSession(token: string | undefined): string | null {
  const [address, exp, sig] = token?.split('.') ?? []
  if (!address || !exp || !sig || !isAddress(address)) return null
  if (!sameText(sig, mac('session', `${address}.${exp}`)) || Number(exp) <= nowS()) return null
  return address
}

// The parts of a sign-in message the server checks.
export function parseSignInMessage(text: string): { domain: string; address: string; nonce: string } | null {
  const lines = text.split('\n')
  const domain = lines[0]?.match(/^(\S+) wants you to sign in with your Solana account:$/)?.[1]
  const address = lines[1]?.trim()
  const nonce = lines
    .find((l) => l.startsWith('Nonce: '))
    ?.slice(7)
    .trim()
  return domain && address && nonce ? { domain, address, nonce } : null
}

export type SignInProof = { address: string; signedMessage: Uint8Array; signature: Uint8Array }

// Checks a signed sign-in message and returns the wallet it proves, or why it fails.
export async function verifySignIn(
  proof: SignInProof,
  expectedDomain: string,
): Promise<{ address: string } | { error: string }> {
  const message = parseSignInMessage(new TextDecoder().decode(proof.signedMessage))
  if (!message) return { error: "That isn't a sign-in message." }
  // Wallets name the site by host, some without the port, so the port is optional.
  const host = new URL(`http://${expectedDomain}`)
  if (message.domain !== host.host && message.domain !== host.hostname) {
    return { error: 'The sign-in message is for a different site.' }
  }
  if (message.address !== proof.address || !isAddress(proof.address))
    return { error: 'The sign-in message is for a different wallet.' }
  if (!checkNonce(message.nonce)) return { error: 'This sign-in request expired. Try again.' }
  if (proof.signature.length !== 64) return { error: 'The signature is malformed.' }
  const key = await getPublicKeyFromAddress(proof.address)
  const ok = await verifySignature(key, proof.signature as SignatureBytes, proof.signedMessage)
  return ok ? { address: proof.address } : { error: "The signature doesn't match the wallet." }
}
