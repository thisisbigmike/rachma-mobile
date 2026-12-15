import AsyncStorage from '@react-native-async-storage/async-storage'
import { formatFiat, type Fiat } from '@/features/pay/fiat'

// The wallet's Rachma payments: every charge it made as a merchant and every
// payment it sent as a customer, kept on the phone. The chain holds the USDC;
// this holds what it was for (the shop, the local price, the token paid with).

export type LedgerEntry = {
  reference: string
  // received: this wallet charged; paid: this wallet paid someone's code.
  side: 'received' | 'paid'
  status: 'waiting' | 'paid'
  // The price in local money when the charge set one; a paid code may only carry text.
  fiat: Fiat | null
  fiatAmount: number | null
  priceText: string | null
  usdc: string
  label: string | null
  // The merchant, for payments this wallet sent.
  counterparty: string | null
  paidWith: { symbol: string; amount: number } | null
  rate: number | null
  signature: string | null
  createdAt: number
  paidAt: number | null
}

// A charge nobody paid within a day is shown as expired, not waiting.
export const WAIT_MS = 24 * 60 * 60 * 1000

const key = (wallet: string) => `pay.ledger.${wallet}`

export async function loadLedger(wallet: string): Promise<LedgerEntry[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(key(wallet))) ?? '[]') as LedgerEntry[]
    return list.sort((a, b) => (b.paidAt ?? b.createdAt) - (a.paidAt ?? a.createdAt))
  } catch {
    return []
  }
}

async function save(wallet: string, list: LedgerEntry[]): Promise<void> {
  await AsyncStorage.setItem(key(wallet), JSON.stringify(list))
}

export async function recordEntry(wallet: string, entry: LedgerEntry): Promise<void> {
  const list = await loadLedger(wallet)
  await save(wallet, [entry, ...list.filter((e) => e.reference !== entry.reference)])
}

export async function markPaid(wallet: string, reference: string, signature: string | null): Promise<LedgerEntry | null> {
  const list = await loadLedger(wallet)
  const entry = list.find((e) => e.reference === reference)
  if (!entry) return null
  if (entry.status !== 'paid') {
    entry.status = 'paid'
    entry.signature = signature ?? entry.signature
    entry.paidAt = Date.now()
    await save(wallet, list)
  }
  return entry
}

// A charge cancelled before anyone paid it leaves no trace.
export async function removeEntry(wallet: string, reference: string): Promise<void> {
  const list = await loadLedger(wallet)
  await save(wallet, list.filter((e) => e.reference !== reference || e.status === 'paid'))
}

export async function findEntry(wallet: string, reference: string): Promise<LedgerEntry | null> {
  return (await loadLedger(wallet)).find((e) => e.reference === reference) ?? null
}

// The price as the customer saw it: local money, the code's own text, or USDC.
export const priceOf = (e: LedgerEntry) =>
  e.fiat && e.fiatAmount !== null ? formatFiat(e.fiat, e.fiatAmount) : (e.priceText ?? `${e.usdc} USDC`)

export function isExpired(e: LedgerEntry, now = Date.now()): boolean {
  return e.status === 'waiting' && now - e.createdAt > WAIT_MS
}

export type LedgerTotals = { count: number; usdc: number; fiat: Partial<Record<Fiat, number>> }

// Paid entries on one side since a time: how many, the USDC, and the local money by currency.
export function totals(list: LedgerEntry[], side: LedgerEntry['side'], since = 0): LedgerTotals {
  const out: LedgerTotals = { count: 0, usdc: 0, fiat: {} }
  for (const e of list) {
    if (e.side !== side || e.status !== 'paid' || (e.paidAt ?? e.createdAt) < since) continue
    out.count += 1
    out.usdc += Number(e.usdc)
    if (e.fiat && e.fiatAmount !== null) out.fiat[e.fiat] = (out.fiat[e.fiat] ?? 0) + e.fiatAmount
  }
  return out
}

export function startOfToday(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
}

const cell = (v: string | number | null) => {
  const s = v === null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function ledgerCsv(list: LedgerEntry[]): string {
  const rows: (string | number | null)[][] = [
    ['date', 'side', 'status', 'shop', 'price', 'currency', 'usdc', 'paid_with', 'merchant', 'reference', 'signature'],
  ]
  for (const e of list) {
    rows.push([
      new Date(e.paidAt ?? e.createdAt).toISOString(),
      e.side,
      isExpired(e) ? 'expired' : e.status,
      e.label,
      e.fiatAmount ?? e.priceText,
      e.fiat?.toUpperCase() ?? null,
      e.usdc,
      e.paidWith ? `${e.paidWith.amount} ${e.paidWith.symbol}` : null,
      e.counterparty,
      e.reference,
      e.signature,
    ])
  }
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n'
}
