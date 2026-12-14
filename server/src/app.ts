import { Hono, type Context } from 'hono'
import { z } from 'zod'
import { issueNonce, issueSession, readSession, verifySignIn } from './auth.js'
import { getHoldings } from './holdings.js'
import { getInsights, insightsBody, InsightsError } from './insights.js'
import { readWatched, searchTokens } from './watch.js'
import { buildPayment, chargeStatus, createCharge, fiatRates, FIATS, isFiat, localRates, payOptions, PayError, USDC_MINT } from './pay.js'
import { getHistory } from './report.js'

// The Rachma app's API. The app signs in with its wallet, then asks for that
// wallet's priced history. Only the signed-in wallet's own history is served.

export const app = new Hono()

const base64 = z.string().transform((s, ctx) => {
  const bytes = Buffer.from(s, 'base64')
  if (!bytes.length) ctx.addIssue({ code: 'custom', message: 'Expected base64' })
  return new Uint8Array(bytes)
})
const signInBody = z.object({ address: z.string(), signedMessage: base64, signature: base64 })

app.get('/', (c) => c.json({ name: 'Rachma API', ok: true }))

app.post('/auth/nonce', (c) => c.json({ nonce: issueNonce(), issuedAt: new Date().toISOString() }))

app.post('/auth/verify', async (c) => {
  const parsed = signInBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Send the address, signed message and signature.' }, 400)
  const result = await verifySignIn(parsed.data, new URL(c.req.url).host)
  if ('error' in result) return c.json({ error: result.error }, 401)
  return c.json({ address: result.address, token: issueSession(result.address) })
})

app.get('/history', async (c) => {
  const address = readSession(c.req.header('authorization')?.replace(/^Bearer /, ''))
  if (!address) return c.json({ error: 'Sign in again to load your history.' }, 401)
  return c.json(await getHistory(address, c.req.query('fresh') === '1'))
})

app.get('/holdings', async (c) => {
  const address = readSession(c.req.header('authorization')?.replace(/^Bearer /, ''))
  if (!address) return c.json({ error: 'Sign in again to load your holdings.' }, 401)
  return c.json(await getHoldings(address))
})

app.post('/insights', async (c) => {
  const address = readSession(c.req.header('authorization')?.replace(/^Bearer /, ''))
  if (!address) return c.json({ error: 'Sign in again to get AI notes.' }, 401)
  const parsed = insightsBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Send this year’s summary.' }, 400)
  try {
    return c.json(await getInsights(parsed.data))
  } catch (e) {
    if (e instanceof InsightsError) return c.json({ error: e.message }, e.status)
    throw e
  }
})

// ---------- pay with any token ----------

const signedIn = (c: { req: { header: (n: string) => string | undefined } }) => readSession(c.req.header('authorization')?.replace(/^Bearer /, ''))
const payError = (c: Context, e: unknown) => {
  if (e instanceof PayError) return c.json({ error: e.message }, e.status)
  throw e
}
const rawAmount = z.string().regex(/^\d{1,15}$/).transform((s) => BigInt(s))
const solAddress = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)

// What one USDC is in each local currency: CoinGecko's mid rate, and P2P
// market buy and sell rates where there is a market.
app.get('/pay/rates', async (c) => {
  if (!signedIn(c)) return c.json({ error: 'Sign in again.' }, 401)
  try {
    const [rates, local] = await Promise.all([fiatRates(), localRates()])
    // Buy and sell only: where a rate comes from stays on the server.
    const rounded = Object.fromEntries(Object.entries(local).map(([f, r]) => [f, { buy: r.buy, sell: r.sell }]))
    return c.json({ fiats: FIATS, rates, local: rounded })
  } catch (e) {
    return payError(c, e)
  }
})

// The merchant (the signed-in wallet) prices a sale in local money.
app.post('/pay/charge', async (c) => {
  const merchant = signedIn(c)
  if (!merchant) return c.json({ error: 'Sign in again.' }, 401)
  const body = z.object({ fiat: z.string(), amount: z.number().positive(), label: z.string().max(40).optional() }).safeParse(await c.req.json().catch(() => null))
  if (!body.success || !isFiat(body.data.fiat)) return c.json({ error: 'Send a currency and an amount.' }, 400)
  try {
    return c.json(await createCharge(merchant, body.data.fiat, body.data.amount, body.data.label?.trim() || 'Rachma'))
  } catch (e) {
    return payError(c, e)
  }
})

// Is this charge paid yet? Only the merchant who made it can ask.
app.get('/pay/status', async (c) => {
  const merchant = signedIn(c)
  if (!merchant) return c.json({ error: 'Sign in again.' }, 401)
  const reference = solAddress.safeParse(c.req.query('reference'))
  if (!reference.success) return c.json({ error: 'Send the charge reference.' }, 400)
  try {
    return c.json(await chargeStatus(merchant, reference.data))
  } catch (e) {
    return payError(c, e)
  }
})

// The customer's ways to pay a charge: each token they hold that covers it,
// with Jupiter's exact-USDC quote and a pool-liquidity warning.
app.get('/pay/options', async (c) => {
  const payer = signedIn(c)
  if (!payer) return c.json({ error: 'Sign in again.' }, 401)
  const usdcRaw = rawAmount.safeParse(c.req.query('usdcRaw'))
  if (!usdcRaw.success) return c.json({ error: 'Send the amount in micro-USDC.' }, 400)
  try {
    return c.json({ usdcMint: USDC_MINT, options: await payOptions(payer, usdcRaw.data) })
  } catch (e) {
    return payError(c, e)
  }
})

// The unsigned payment transaction, for the customer's wallet to sign and send.
app.post('/pay/build', async (c) => {
  const payer = signedIn(c)
  if (!payer) return c.json({ error: 'Sign in again.' }, 401)
  const body = z
    .object({ merchant: solAddress, reference: solAddress, usdcRaw: rawAmount, inputMint: solAddress })
    .safeParse(await c.req.json().catch(() => null))
  if (!body.success) return c.json({ error: 'Send the charge and the token to pay with.' }, 400)
  try {
    return c.json({ transaction: await buildPayment({ payer, ...body.data }) })
  } catch (e) {
    return payError(c, e)
  }
})

// ---------- price alerts on any token ----------

// Find a token to watch by name, symbol or mint address.
app.get('/watch/search', async (c) => {
  if (!signedIn(c)) return c.json({ error: 'Sign in again.' }, 401)
  const q = (c.req.query('q') ?? '').slice(0, 64)
  return c.json({ tokens: await searchTokens(q) })
})

// Current price, liquidity and (where asked) biggest holder of watched tokens.
app.get('/watch/read', async (c) => {
  if (!signedIn(c)) return c.json({ error: 'Sign in again.' }, 401)
  const list = (name: string) => (c.req.query(name) ?? '').split(',').filter((m) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m))
  const mints = list('mints').slice(0, 30)
  const holders = list('holders').filter((m) => mints.includes(m)).slice(0, 10)
  if (!mints.length) return c.json({ readings: [] })
  return c.json({ readings: await readWatched(mints, holders) })
})

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'Something went wrong loading your history. Try again in a moment.' }, 500)
})

// Vercel serves this file directly (it looks for src/app.ts first).
export default app
