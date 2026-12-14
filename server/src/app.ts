import { Hono } from 'hono'
import { z } from 'zod'
import { issueNonce, issueSession, readSession, verifySignIn } from './auth.js'
import { getHoldings } from './holdings.js'
import { getInsights, insightsBody, InsightsError } from './insights.js'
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

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'Something went wrong loading your history. Try again in a moment.' }, 500)
})

// Vercel serves this file directly (it looks for src/app.ts first).
export default app
