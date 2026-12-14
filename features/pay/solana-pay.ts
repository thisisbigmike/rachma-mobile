// Reads a Solana Pay transfer request (what a merchant's QR code or NFC tag
// holds). Only USDC requests are accepted: that's what merchants settle in.

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export type PayRequest = {
  merchant: string
  usdc: string
  usdcRaw: string
  reference: string
  label: string | null
  message: string | null
}

// "3.61716" → "3617160", exactly, without floating point.
export function usdcToRaw(amount: string): string | null {
  const m = /^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(amount)
  if (!m) return null
  const raw = BigInt(m[1]) * 1_000_000n + BigInt((m[2] ?? '').padEnd(6, '0'))
  return raw > 0n ? raw.toString() : null
}

export function parsePayRequest(text: string): PayRequest | { error: string } {
  const trimmed = text.trim()
  if (!trimmed.toLowerCase().startsWith('solana:')) return { error: 'That isn’t a Solana Pay code.' }
  const [head, query = ''] = trimmed.slice('solana:'.length).split('?')
  const merchant = decodeURIComponent(head)
  if (!ADDRESS_RE.test(merchant)) return { error: 'This code asks the wallet to sign something, not to pay. Rachma only pays USDC requests.' }
  const q = new URLSearchParams(query)
  if (q.get('spl-token') !== USDC_MINT) return { error: 'This request isn’t priced in USDC.' }
  const usdc = q.get('amount') ?? ''
  const usdcRaw = usdcToRaw(usdc)
  if (!usdcRaw) return { error: 'This request has no amount.' }
  const reference = q.getAll('reference')[0] ?? ''
  if (!ADDRESS_RE.test(reference)) return { error: 'This request has no reference, so the merchant couldn’t see the payment.' }
  return { merchant, usdc, usdcRaw, reference, label: q.get('label'), message: q.get('message') }
}
