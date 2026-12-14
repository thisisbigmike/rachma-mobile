import { createHash } from 'node:crypto'
import { address, getBase58Encoder, getPublicKeyFromAddress, verifySignature, type SignatureBytes } from '@solana/kit'
import { z } from 'zod'
import { rachmaGateway, rachmaPayerKey } from './config.js'

// AI notes on the user's trading habits, written by a model reached through
// Rachma: the gateway routes the call to the cheapest provider above a minimum
// reputation and returns a receipt signed by that provider. We check the
// signature here before showing the answer, so the app can say who answered.

// The market model to ask for, as listed on the Rachma gateway.
const MODEL = process.env.RACHMA_MODEL?.trim() || 'gpt-oss-120b'
// Only providers that keep passing Rachma's spot-checks.
const MIN_REPUTATION = Number(process.env.RACHMA_MIN_REPUTATION ?? 0.9)

// fetch that pays a gateway's 402 in USDC over x402 when a payer key is set,
// as Rachma's own client does. Built once.
let paying: Promise<typeof fetch> | null = null
function rachmaFetch(): Promise<typeof fetch> {
  const key = rachmaPayerKey()
  if (!key) return Promise.resolve(fetch)
  paying ??= (async () => {
    const { createKeyPairSignerFromBytes } = await import('@solana/kit')
    const { base58 } = await import('@scure/base')
    const { toClientSvmSigner } = await import('@x402/svm')
    const { registerExactSvmScheme } = await import('@x402/svm/exact/client')
    const { x402Client } = await import('@x402/core/client')
    const { wrapFetchWithPayment } = await import('@x402/fetch')
    const signer = await createKeyPairSignerFromBytes(base58.decode(key))
    return wrapFetchWithPayment(fetch, registerExactSvmScheme(new x402Client(), { signer: toClientSvmSigner(signer) }))
  })()
  return paying
}

const reasonTotal = z.object({
  reason: z.string().max(20),
  pnl: z.number().finite(),
  sales: z.number().int().min(0),
  wins: z.number().int().min(0),
})
export const insightsBody = z.object({
  year: z.number().int().min(2015).max(2100),
  net: z.number().finite(),
  winRate: z.number().min(0).max(1).nullable(),
  sales: z.number().int().min(0),
  byReason: z.array(reasonTotal).max(10),
  tokens: z.array(z.object({ symbol: z.string().max(20), pnl: z.number().finite(), sales: z.number().int().min(0) })).max(10),
})
export type InsightsBody = z.infer<typeof insightsBody>

type Receipt = {
  id: string
  providerId: string
  signer: string
  model: string
  requestHash: string
  responseHash: string
  priceMicroUsd: number
  paymentRef: string | null
  signature: string
  [key: string]: unknown
}

export type Insights = {
  text: string
  model: string
  provider: string
  priceUsd: number
  receiptId: string
  // The provider's signature over the receipt checks out, and the receipt
  // covers exactly the request we sent and the answer we got.
  verified: boolean
  // Solana transaction of the USDC payment, when the call was paid.
  paymentTx: string | null
}

export class InsightsError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 502 | 503,
  ) {
    super(message)
  }
}

// Deterministic JSON, the way Rachma hashes and signs: keys sorted, no spaces.
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`).join(',')}}`
}

const sha256 = (data: string) => new Uint8Array(createHash('sha256').update(data).digest())
const sha256Hex = (data: string) => createHash('sha256').update(data).digest('hex')

export async function verifyReceipt(receipt: Receipt): Promise<boolean> {
  try {
    const { signature, ...body } = receipt
    const key = await getPublicKeyFromAddress(address(body.signer))
    const sig = getBase58Encoder().encode(signature) as SignatureBytes
    return await verifySignature(key, sig, sha256(canonical(body)))
  } catch {
    return false
  }
}

const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`

export function prompt(s: InsightsBody): string {
  const reasons = s.byReason.length
    ? s.byReason.map((r) => `- ${r.reason}: ${usd(r.pnl)} over ${r.sales} sales, ${r.wins} won`).join('\n')
    : '- No buys tagged with a reason yet.'
  const tokens = s.tokens.length ? s.tokens.map((t) => `- ${t.symbol}: ${usd(t.pnl)} over ${t.sales} sales`).join('\n') : '- No sales.'
  return [
    `Year ${s.year}. Realized profit and loss: ${usd(s.net)} over ${s.sales} sales.`,
    `Win rate: ${s.winRate === null ? 'unknown' : `${Math.round(s.winRate * 100)}%`}.`,
    'Profit and loss by why the trader said they bought:',
    reasons,
    'Profit and loss by token:',
    tokens,
  ].join('\n')
}

const SYSTEM =
  'You read a Solana trader\'s own profit and loss summary and write 3 short notes on their habits, in plain everyday words. ' +
  'Each note is one sentence, starts with "- ", and names a number from the summary. Plain text only: no Markdown, no bold. ' +
  'Say which reasons for buying made or lost them money. Give no financial advice and no price predictions. ' +
  'If there is too little data, say so in one note.'

export async function getInsights(summary: InsightsBody): Promise<Insights> {
  const gateway = rachmaGateway()
  if (!gateway) throw new InsightsError('AI notes aren’t switched on yet.', 503)

  const body = {
    model: MODEL,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: prompt(summary) },
    ],
    // Room for a reasoning model's thinking as well as the three short notes.
    max_tokens: 1200,
    temperature: 0.3,
    rachma: { min_reputation: MIN_REPUTATION },
  }
  const pay = await rachmaFetch()
  const call = () =>
    pay(`${gateway}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(75_000),
    }).catch(() => null)
  // A free-tier gateway sleeps when idle: the first call wakes it, and until its
  // first spot-checks finish no provider has the reputation to be picked (404).
  let res = await call()
  for (let i = 0; i < 3 && res?.status === 404; i++) {
    await new Promise((r) => setTimeout(r, 10_000))
    res = await call()
  }
  if (!res) throw new InsightsError('Rachma didn’t answer. Try again in a minute.', 502)
  if (res.status === 402) throw new InsightsError('Rachma wants payment for this call, and this server has no wallet set up.', 503)
  const json = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string } }[]
    rachma?: { provider?: { name?: string }; receipt?: Receipt }
    error?: string
  } | null
  const raw = json?.choices?.[0]?.message?.content?.trim()
  // The app shows plain text, so drop any Markdown emphasis the model adds.
  const text = raw?.replace(/\*\*|__|`/g, '')
  const receipt = json?.rachma?.receipt
  if (!res.ok || !text || !receipt) throw new InsightsError(json?.error ?? 'Rachma couldn’t write notes right now.', 502)

  // The receipt must be signed by its provider and cover this exact exchange.
  const sent = sha256Hex(canonical({ messages: body.messages, max_tokens: body.max_tokens, temperature: body.temperature }))
  const verified = (await verifyReceipt(receipt)) && receipt.requestHash === sent && receipt.responseHash === sha256Hex(json!.choices![0].message!.content!)
  return {
    text,
    model: receipt.model,
    provider: json?.rachma?.provider?.name ?? receipt.providerId,
    priceUsd: receipt.priceMicroUsd / 1e6,
    receiptId: receipt.id,
    verified,
    paymentTx: await paymentTx(res),
  }
}

async function paymentTx(res: Response): Promise<string | null> {
  const header = res.headers.get('PAYMENT-RESPONSE') ?? res.headers.get('X-PAYMENT-RESPONSE')
  if (!header) return null
  try {
    const { decodePaymentResponseHeader } = await import('@x402/fetch')
    return (decodePaymentResponseHeader(header) as { transaction?: string }).transaction ?? null
  } catch {
    return null
  }
}
