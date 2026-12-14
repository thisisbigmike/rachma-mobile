import { heliusKey } from './config.js'

// A wallet's parsed transaction history from Helius, newest first.

export type HeliusTx = {
  signature: string
  timestamp: number
  type: string
  source: string
  fee: number
  feePayer: string
  transactionError: unknown
  accountData: {
    account: string
    nativeBalanceChange: number
    tokenBalanceChanges: {
      userAccount: string
      mint: string
      rawTokenAmount: { tokenAmount: string; decimals: number }
    }[]
  }[]
}

const PAGE = 100

export async function walletTransactions(
  address: string,
  max: number,
): Promise<{ txs: HeliusTx[]; truncated: boolean }> {
  const txs: HeliusTx[] = []
  let before: string | undefined
  while (txs.length < max) {
    const url = new URL(`https://api-mainnet.helius-rpc.com/v0/addresses/${address}/transactions`)
    url.searchParams.set('api-key', heliusKey())
    url.searchParams.set('limit', String(PAGE))
    if (before) url.searchParams.set('before-signature', before)
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Helius history returned ${res.status}`)
    const page = (await res.json()) as HeliusTx[]
    txs.push(...page)
    if (page.length < PAGE) return { txs, truncated: false }
    before = page[page.length - 1].signature
  }
  return { txs: txs.slice(0, max), truncated: true }
}

const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(`https://mainnet.helius-rpc.com/?api-key=${heliusKey()}`, {
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  })
  const body = (await res.json()) as { result?: T; error?: { message: string } }
  if (!res.ok || body.error) throw new Error(`Helius ${method} failed: ${body.error?.message ?? res.status}`)
  return body.result as T
}

type ParsedTokenAccount = {
  account: { data: { parsed: { info: { mint: string; tokenAmount: { uiAmount: number | null } } } } }
}

// What the wallet holds now: SOL plus every token with a balance, in whole units.
export async function walletBalances(address: string): Promise<Map<string, number>> {
  const [lamports, ...programs] = await Promise.all([
    rpc<{ value: number }>('getBalance', [address]),
    ...TOKEN_PROGRAMS.map((programId) =>
      rpc<{ value: ParsedTokenAccount[] }>('getTokenAccountsByOwner', [
        address,
        { programId },
        { encoding: 'jsonParsed' },
      ]),
    ),
  ])
  const balances = new Map<string, number>()
  balances.set('So11111111111111111111111111111111111111112', lamports.value / 1e9)
  for (const { value } of programs) {
    for (const { account } of value) {
      const { mint, tokenAmount } = account.data.parsed.info
      if (tokenAmount.uiAmount) balances.set(mint, (balances.get(mint) ?? 0) + tokenAmount.uiAmount)
    }
  }
  return balances
}
