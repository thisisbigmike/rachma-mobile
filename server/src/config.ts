// Server settings, all from environment variables. Keys stay on the server so
// none of them ship inside the app.

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is not set`)
  return value
}

export function coingecko(): { key: string; plan: 'pro' | 'demo' } {
  return { key: required('COINGECKO_API_KEY'), plan: process.env.COINGECKO_API_PLAN === 'demo' ? 'demo' : 'pro' }
}

export const heliusKey = () => required('HELIUS_API_KEY')
export const sessionSecret = () => required('SESSION_SECRET')

// Rachma's gateway, which routes the AI notes to a model. Optional: without it
// the app hides AI notes.
export const rachmaGateway = () => process.env.RACHMA_GATEWAY_URL?.trim().replace(/\/$/, '') || null

// Base58 secret key of the wallet that pays Rachma per call in USDC (x402).
// Optional: without it only a gateway in free mode can answer.
export const rachmaPayerKey = () => process.env.RACHMA_PAYER_KEY?.trim() || null
