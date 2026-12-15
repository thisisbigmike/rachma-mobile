import { api, type Session } from '@/features/session/session-provider'

// The API's pay endpoints. The merchant and the customer are both the
// signed-in wallet on their own phone.

import type { Fiat } from '@/features/pay/fiat'

export type { Fiat }
// What one USDC costs to buy, and fetches when sold, in local money.
export type LocalRate = { buy: number; sell: number }
export type Rates = { fiats: Fiat[]; rates: Record<Fiat, number>; local: Record<Fiat, LocalRate> }
export type Charge = {
  merchant: string
  fiat: Fiat
  fiatAmount: number
  rate: number
  usdc: string
  usdcRaw: string
  reference: string
  url: string
}
export type PayOption = {
  mint: string
  symbol: string
  image: string | null
  amount: number
  amountMax: number
  valueUsd: number | null
  priceImpactPct: number
  liquidityUsd: number | null
  warning: string | null
}

const auth = (s: Session) => ({ authorization: `Bearer ${s.token}` })

export const getRates = (s: Session) => api<Rates>('/pay/rates', { headers: auth(s) })
export const createCharge = (s: Session, fiat: Fiat, amount: number, label?: string) =>
  api<Charge>('/pay/charge', { method: 'POST', headers: auth(s), body: JSON.stringify({ fiat, amount, label }) })
export const chargeStatus = (s: Session, reference: string) =>
  api<{ paid: boolean; signature: string | null }>(`/pay/status?reference=${reference}`, { headers: auth(s) })
export const payOptions = (s: Session, usdcRaw: string) =>
  api<{ options: PayOption[] }>(`/pay/options?usdcRaw=${usdcRaw}`, { headers: auth(s) })
export const buildPayment = (s: Session, body: { merchant: string; reference: string; usdcRaw: string; inputMint: string }) =>
  api<{ transaction: string }>('/pay/build', { method: 'POST', headers: auth(s), body: JSON.stringify(body) })

export { FIAT_SYMBOL, formatFiat } from '@/features/pay/fiat'
