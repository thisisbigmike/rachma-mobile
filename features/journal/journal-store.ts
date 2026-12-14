import AsyncStorage from '@react-native-async-storage/async-storage'
import type { HistoryEvent } from '@/features/history/history-types'
import type { Journal, Reason } from '@/features/pnl/pnl-engine'

// The trade journal lives on the phone, per wallet: why the user made each buy.
// Plain functions so the background task can use them without React.

const STABLE_OR_SOL = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH',
])

const key = (address: string) => `journal.${address}`
const askedKey = (address: string) => `journal.asked.${address}`

export async function loadJournal(address: string): Promise<Journal> {
  try {
    return JSON.parse((await AsyncStorage.getItem(key(address))) ?? '{}') as Journal
  } catch {
    return {}
  }
}

export async function saveReason(address: string, signature: string, reason: Reason, note?: string): Promise<Journal> {
  const journal = await loadJournal(address)
  journal[signature] = { reason, note, at: Date.now() }
  await AsyncStorage.setItem(key(address), JSON.stringify(journal))
  return journal
}

// Buys the app already asked about, so a notification never repeats.
export async function markAsked(address: string, signatures: string[]): Promise<void> {
  const asked = new Set(await loadAsked(address))
  signatures.forEach((s) => asked.add(s))
  await AsyncStorage.setItem(askedKey(address), JSON.stringify([...asked].slice(-500)))
}

export async function loadAsked(address: string): Promise<string[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(askedKey(address))) ?? '[]') as string[]
  } catch {
    return []
  }
}

export type Buy = { signature: string; timestamp: number; mint: string; amount: number; usd: number | null }

// Swaps that bought a token other than SOL or a stablecoin, newest first: the
// trades worth asking "why?" about.
export function buysIn(events: HistoryEvent[]): Buy[] {
  const buys: Buy[] = []
  for (const e of events) {
    if (e.kind !== 'trade') continue
    const got = e.legs.find((l) => l.amount > 0 && !STABLE_OR_SOL.has(l.mint))
    if (got)
      buys.push({ signature: e.signature, timestamp: e.timestamp, mint: got.mint, amount: got.amount, usd: got.usd })
  }
  return buys.sort((a, b) => b.timestamp - a.timestamp)
}
