import { randomBytes } from 'node:crypto'
import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createTransactionMessage,
  getAddressDecoder,
  getAddressEncoder,
  getBase58Decoder,
  getProgramDerivedAddress,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Blockhash,
  type Instruction,
} from '@solana/kit'
import { coingeckoSimple } from './coingecko.js'
import { rpc } from './helius.js'
import { getHoldings } from './holdings.js'
import { p2pRate } from './p2p.js'

// Pay with any token. A merchant prices a sale in local money; the app turns it
// into an exact USDC amount with CoinGecko's fiat prices and shows it as a
// Solana Pay request. The customer picks any token they hold: the API quotes
// each one with Jupiter (exact USDC out), flags thin pools from CoinGecko's pool
// liquidity, and builds one transaction that swaps and delivers the USDC to the
// merchant, with a memo naming the charge. The customer's wallet signs it; no
// funds pass through the API.

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const SOL_MINT = 'So11111111111111111111111111111111111111112'
const USDC_DECIMALS = 6
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
const SYSTEM_PROGRAM = '11111111111111111111111111111111'
const JUPITER = 'https://lite-api.jup.ag/swap/v1'
const SLIPPAGE_BPS = 100
// A pool this shallow, or a payment this large next to it, moves the price.
const THIN_POOL_USD = 20_000
const MAX_SHARE_OF_POOL = 0.01

export const FIATS = ['ngn', 'usd', 'kes', 'ghs', 'zar', 'eur', 'gbp', 'inr', 'brl', 'php', 'idr', 'mxn'] as const
export type Fiat = (typeof FIATS)[number]
export const isFiat = (x: unknown): x is Fiat => typeof x === 'string' && (FIATS as readonly string[]).includes(x)

export class PayError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 | 422 | 502,
  ) {
    super(message)
  }
}

// ---------- fiat prices ----------

let rates: { at: number; value: Promise<Record<Fiat, number>> } | null = null

// What one USDC is worth in each local currency, from CoinGecko's simple price.
export function fiatRates(): Promise<Record<Fiat, number>> {
  if (rates && Date.now() - rates.at < 60_000) return rates.value
  const value = coingeckoSimple(['usd-coin'], [...FIATS]).then((r) => {
    const row = r['usd-coin'] ?? {}
    const out = {} as Record<Fiat, number>
    for (const f of FIATS) {
      if (!(row[f] > 0)) throw new PayError('CoinGecko has no exchange rate right now. Try again in a minute.', 502)
      out[f] = row[f]
    }
    return out
  })
  rates = { at: Date.now(), value }
  value.catch(() => (rates = null))
  return value
}

// What one USDC costs to buy and fetches when sold, in each local currency:
// P2P market rates where there is a market, else CoinGecko's mid rate.
export type LocalRate = { buy: number; sell: number; source: string }

export async function localRates(): Promise<Record<Fiat, LocalRate>> {
  const mid = await fiatRates()
  const out = {} as Record<Fiat, LocalRate>
  await Promise.all(
    FIATS.map(async (f) => {
      const p2p = f === 'usd' ? null : await p2pRate(f)
      out[f] = p2p ?? { buy: mid[f], sell: mid[f], source: 'CoinGecko' }
    }),
  )
  return out
}

// ---------- charges ----------

export type Charge = {
  merchant: string
  fiat: Fiat
  fiatAmount: number
  // Local money the merchant gets for one USDC when they sell it.
  rate: number
  usdc: string
  usdcRaw: string
  reference: string
  url: string
  createdAt: number
}

// Local money to whole micro-USDC, rounded up so the merchant is never short.
export function toUsdcRaw(fiatAmount: number, rate: number): bigint {
  return BigInt(Math.ceil((fiatAmount / rate) * 10 ** USDC_DECIMALS - 1e-6))
}

export const formatUsdc = (raw: bigint) => {
  const s = raw.toString().padStart(USDC_DECIMALS + 1, '0')
  return `${s.slice(0, -USDC_DECIMALS)}.${s.slice(-USDC_DECIMALS)}`.replace(/\.?0+$/, '')
}

// A Solana Pay transfer request, so any Solana Pay wallet can pay it too.
export function solanaPayUrl(c: { merchant: string; usdc: string; reference: string; label: string; message: string }): string {
  const q = new URLSearchParams({
    amount: c.usdc,
    'spl-token': USDC_MINT,
    reference: c.reference,
    label: c.label,
    message: c.message,
  })
  return `solana:${c.merchant}?${q.toString().replace(/\+/g, '%20')}`
}

const SYMBOL: Record<Fiat, string> = {
  ngn: '₦', usd: '$', kes: 'KSh ', ghs: 'GH₵', zar: 'R', eur: '€', gbp: '£', inr: '₹', brl: 'R$', php: '₱', idr: 'Rp', mxn: 'MX$',
}
export const formatFiat = (fiat: Fiat, n: number) =>
  `${SYMBOL[fiat]}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

export async function createCharge(merchant: string, fiat: Fiat, fiatAmount: number, label: string): Promise<Charge> {
  if (!(fiatAmount > 0) || fiatAmount > 1e9) throw new PayError('Enter an amount above zero.', 400)
  const rate = (await localRates())[fiat].sell
  const usdcRaw = toUsdcRaw(fiatAmount, rate)
  if (usdcRaw < 10_000n) throw new PayError('That’s under one US cent. Enter a bigger amount.', 400)
  const reference = getBase58Decoder().decode(randomBytes(32))
  const usdc = formatUsdc(usdcRaw)
  return {
    merchant,
    fiat,
    fiatAmount,
    rate,
    usdc,
    usdcRaw: usdcRaw.toString(),
    reference,
    url: solanaPayUrl({ merchant, usdc, reference, label, message: formatFiat(fiat, fiatAmount) }),
    createdAt: Date.now(),
  }
}

export const memoFor = (reference: string) => `rachma:pay:${reference}`

// ---------- paying options ----------

type JupiterQuote = {
  inputMint: string
  inAmount: string
  outAmount: string
  otherAmountThreshold: string
  priceImpactPct: string
  routePlan: { swapInfo: { label?: string } }[]
}

async function jupiter<T>(path: string, init?: RequestInit): Promise<T> {
  const call = () =>
    fetch(JUPITER + path, { ...init, headers: { accept: 'application/json', 'content-type': 'application/json' } })
  let res = await call()
  if (res.status === 429 || res.status >= 500) {
    await new Promise((r) => setTimeout(r, 1000))
    res = await call()
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string; errorCode?: string }) | null
  if (!res.ok || !body) {
    if (/route|TOKEN_NOT_TRADABLE/i.test(`${body?.error} ${body?.errorCode}`)) throw new PayError('No market can turn this token into USDC right now.', 422)
    throw new PayError(`Jupiter returned ${res.status}.`, 502)
  }
  return body
}

export const quoteExactUsdc = (inputMint: string, usdcRaw: bigint) =>
  jupiter<JupiterQuote>(
    `/quote?${new URLSearchParams({ inputMint, outputMint: USDC_MINT, amount: usdcRaw.toString(), swapMode: 'ExactOut', slippageBps: String(SLIPPAGE_BPS) })}`,
  )

export type PayOption = {
  mint: string
  symbol: string
  image: string | null
  // What the customer pays, in the token's own units, at most (with slippage).
  amount: number
  amountMax: number
  valueUsd: number | null
  priceImpactPct: number
  liquidityUsd: number | null
  warning: string | null
}

// A payment is risky when the token's pools are shallow or the trade itself moves the price.
export function liquidityWarning(usdcNeeded: number, liquidityUsd: number | null, impactPct: number): string | null {
  if (impactPct >= 2) return `Paying with this moves its price about ${impactPct.toFixed(1)}%.`
  if (liquidityUsd === null) return 'CoinGecko has no pool data for this token.'
  if (liquidityUsd < THIN_POOL_USD) return `Thin market: only $${Math.round(liquidityUsd).toLocaleString('en-US')} in its pools.`
  if (usdcNeeded > liquidityUsd * MAX_SHARE_OF_POOL) return 'This payment is large next to the token’s pools.'
  return null
}

const decimalsCache = new Map<string, number>([[SOL_MINT, 9], [USDC_MINT, USDC_DECIMALS]])
async function decimalsOf(mint: string): Promise<number> {
  const hit = decimalsCache.get(mint)
  if (hit !== undefined) return hit
  const { value } = await rpc<{ value: { decimals: number } }>('getTokenSupply', [mint])
  decimalsCache.set(mint, value.decimals)
  return value.decimals
}

// The tokens this customer can pay with, cheapest to use first. Quotes only the
// holdings worth enough to cover the charge, at most six of them.
export async function payOptions(payer: string, usdcRaw: bigint): Promise<PayOption[]> {
  const usdcNeeded = Number(usdcRaw) / 10 ** USDC_DECIMALS
  const { holdings } = await getHoldings(payer)
  const candidates = holdings
    .filter((h) => h.valueUsd !== null && h.valueUsd >= usdcNeeded * 1.01)
    .slice(0, 6)
  const options = await Promise.all(
    candidates.map(async (h): Promise<PayOption | null> => {
      if (h.mint === USDC_MINT) {
        return { mint: h.mint, symbol: 'USDC', image: h.image, amount: usdcNeeded, amountMax: usdcNeeded, valueUsd: h.valueUsd, priceImpactPct: 0, liquidityUsd: h.liquidityUsd, warning: null }
      }
      try {
        const [quote, decimals] = await Promise.all([quoteExactUsdc(h.mint, usdcRaw), decimalsOf(h.mint)])
        const impact = Number(quote.priceImpactPct) * 100
        return {
          mint: h.mint,
          symbol: h.symbol,
          image: h.image,
          amount: Number(quote.inAmount) / 10 ** decimals,
          amountMax: Number(quote.otherAmountThreshold) / 10 ** decimals,
          valueUsd: h.valueUsd,
          priceImpactPct: impact,
          liquidityUsd: h.liquidityUsd,
          warning: liquidityWarning(usdcNeeded, h.liquidityUsd, impact),
        }
      } catch {
        return null
      }
    }),
  )
  return options
    .filter((o): o is PayOption => o !== null)
    .sort((a, b) => Number(!!a.warning) - Number(!!b.warning) || a.priceImpactPct - b.priceImpactPct)
}

// ---------- the payment transaction ----------

type JupiterIx = { programId: string; accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[]; data: string }
type SwapInstructions = {
  computeBudgetInstructions?: JupiterIx[]
  setupInstructions?: JupiterIx[]
  swapInstruction: JupiterIx
  cleanupInstruction?: JupiterIx | null
  otherInstructions?: JupiterIx[]
  addressLookupTableAddresses?: string[]
}

const role = (signer: boolean, writable: boolean) =>
  signer
    ? writable
      ? AccountRole.WRITABLE_SIGNER
      : AccountRole.READONLY_SIGNER
    : writable
      ? AccountRole.WRITABLE
      : AccountRole.READONLY

function fromJupiter(ix: JupiterIx): Instruction {
  return {
    programAddress: address(ix.programId),
    accounts: ix.accounts.map((a) => ({ address: address(a.pubkey), role: role(a.isSigner, a.isWritable) })),
    data: new Uint8Array(Buffer.from(ix.data, 'base64')),
  }
}

export async function associatedTokenAddress(owner: string, mint: string): Promise<Address> {
  const enc = getAddressEncoder()
  const [pda] = await getProgramDerivedAddress({
    programAddress: address(ATA_PROGRAM),
    seeds: [enc.encode(address(owner)), enc.encode(address(TOKEN_PROGRAM)), enc.encode(address(mint))],
  })
  return pda
}

function createAtaIdempotent(payer: string, ata: Address, owner: string, mint: string): Instruction {
  return {
    programAddress: address(ATA_PROGRAM),
    accounts: [
      { address: address(payer), role: AccountRole.WRITABLE_SIGNER },
      { address: ata, role: AccountRole.WRITABLE },
      { address: address(owner), role: AccountRole.READONLY },
      { address: address(mint), role: AccountRole.READONLY },
      { address: address(SYSTEM_PROGRAM), role: AccountRole.READONLY },
      { address: address(TOKEN_PROGRAM), role: AccountRole.READONLY },
    ],
    data: new Uint8Array([1]),
  }
}

function transferChecked(source: Address, mint: string, destination: Address, owner: string, amount: bigint, decimals: number): Instruction {
  const data = new Uint8Array(10)
  data[0] = 12
  new DataView(data.buffer).setBigUint64(1, amount, true)
  data[9] = decimals
  return {
    programAddress: address(TOKEN_PROGRAM),
    accounts: [
      { address: source, role: AccountRole.WRITABLE },
      { address: address(mint), role: AccountRole.READONLY },
      { address: destination, role: AccountRole.WRITABLE },
      { address: address(owner), role: AccountRole.READONLY_SIGNER },
    ],
    data,
  }
}

export const memoInstruction = (text: string): Instruction => ({
  programAddress: address(MEMO_PROGRAM),
  accounts: [],
  data: new TextEncoder().encode(text),
})

async function lookupTables(addresses: string[]): Promise<Record<Address, Address[]>> {
  if (!addresses.length) return {}
  const { value } = await rpc<{ value: ({ data: [string, string] } | null)[] }>('getMultipleAccounts', [addresses, { encoding: 'base64' }])
  const dec = getAddressDecoder()
  const out: Record<Address, Address[]> = {}
  value.forEach((acct, i) => {
    if (!acct) return
    // An address lookup table: a 56-byte header, then 32-byte addresses.
    const bytes = Buffer.from(acct.data[0], 'base64')
    const list: Address[] = []
    for (let o = 56; o + 32 <= bytes.length; o += 32) list.push(dec.decode(bytes.subarray(o, o + 32)))
    out[address(addresses[i])] = list
  })
  return out
}

// Builds the unsigned transaction: swap the chosen token into exactly the
// charged USDC, delivered to the merchant's USDC account, plus the memo.
export async function buildPayment(p: { payer: string; merchant: string; usdcRaw: bigint; reference: string; inputMint: string }): Promise<string> {
  if (p.payer === p.merchant) throw new PayError('You can’t pay your own charge.', 409)
  const merchantAta = await associatedTokenAddress(p.merchant, USDC_MINT)
  const instructions: Instruction[] = [createAtaIdempotent(p.payer, merchantAta, p.merchant, USDC_MINT)]
  let tables: Record<Address, Address[]> = {}

  if (p.inputMint === USDC_MINT) {
    const payerAta = await associatedTokenAddress(p.payer, USDC_MINT)
    instructions.push(transferChecked(payerAta, USDC_MINT, merchantAta, p.payer, p.usdcRaw, USDC_DECIMALS))
  } else {
    const quote = await quoteExactUsdc(p.inputMint, p.usdcRaw)
    const swap = await jupiter<SwapInstructions>('/swap-instructions', {
      method: 'POST',
      body: JSON.stringify({
        quoteResponse: quote,
        userPublicKey: p.payer,
        destinationTokenAccount: merchantAta,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: 'auto',
      }),
    })
    instructions.unshift(...(swap.computeBudgetInstructions ?? []).map(fromJupiter))
    instructions.push(...(swap.setupInstructions ?? []).map(fromJupiter), fromJupiter(swap.swapInstruction))
    if (swap.cleanupInstruction) instructions.push(fromJupiter(swap.cleanupInstruction))
    tables = await lookupTables(swap.addressLookupTableAddresses ?? [])
  }
  instructions.push(memoInstruction(memoFor(p.reference)))

  const { value: latest } = await rpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>('getLatestBlockhash', [{ commitment: 'confirmed' }])
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(p.payer), m),
    (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: latest.blockhash as Blockhash, lastValidBlockHeight: BigInt(latest.lastValidBlockHeight) }, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
    (m) => compressTransactionMessageUsingAddressLookupTables(m, tables),
  )
  const wire = Buffer.from(getTransactionEncoder().encode(compileTransaction(message))).toString('base64')

  // Dry run it so the customer is never asked to sign something that fails.
  const sim = await rpc<{ value: { err: unknown; logs?: string[] } }>('simulateTransaction', [
    wire,
    { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' },
  ])
  if (sim.value.err) {
    const logs = (sim.value.logs ?? []).join(' ')
    if (process.env.DEBUG_PAY) console.error(JSON.stringify(sim.value.err), (sim.value.logs ?? []).slice(-8))
    if (/insufficient|0x1\b/i.test(logs)) throw new PayError('Your wallet doesn’t have enough of this token, plus a little SOL for the fee.', 422)
    if (/Account is frozen/i.test(logs)) throw new PayError('This USDC account is frozen, so it can’t receive or send USDC.', 422)
    if (/slippage|0x1771/i.test(logs)) throw new PayError('The price moved. Try again.', 409)
    throw new PayError('This payment would fail on Solana. Try another token.', 422)
  }
  return wire
}

// ---------- confirmation ----------

export type PayStatus = { paid: boolean; signature: string | null }

// A charge is paid once a confirmed transaction to the merchant's USDC account
// carries its memo, or (for other Solana Pay wallets) names its reference.
export async function chargeStatus(merchant: string, reference: string): Promise<PayStatus> {
  const merchantAta = await associatedTokenAddress(merchant, USDC_MINT)
  const memo = memoFor(reference)
  type Sig = { signature: string; err: unknown; memo: string | null }
  const [toMerchant, toReference] = await Promise.all([
    rpc<Sig[]>('getSignaturesForAddress', [merchantAta, { limit: 25, commitment: 'confirmed' }]),
    rpc<Sig[]>('getSignaturesForAddress', [reference, { limit: 5, commitment: 'confirmed' }]),
  ])
  const hit = toMerchant.find((s) => !s.err && s.memo?.includes(memo)) ?? toReference.find((s) => !s.err)
  return { paid: !!hit, signature: hit?.signature ?? null }
}
