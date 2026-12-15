import AsyncStorage from '@react-native-async-storage/async-storage'
import { startOfToday, totals, type LedgerEntry } from '@/features/pay/ledger'
import { formatFiat, type Fiat } from '@/features/pay/fiat'

// What the sales widget shows, worked out from the ledger and saved, so the
// widget draws without the network or the wallet.

export type SalesSnapshot = { count: number; headline: string; subline: string; last: string; updatedAt: number }

const KEY = 'widget.sales'

const usdc = (n: number) => `${n.toFixed(2)} USDC`

export function salesOf(list: LedgerEntry[], now = new Date()): SalesSnapshot {
  const today = totals(list, 'received', startOfToday(now))
  // The local money taken most today leads; USDC follows.
  const [fiat, amount] = (Object.entries(today.fiat) as [Fiat, number][]).sort((a, b) => b[1] - a[1])[0] ?? []
  const lastSale = list.find((e) => e.side === 'received' && e.status === 'paid')
  return {
    count: today.count,
    headline: fiat ? formatFiat(fiat, amount!) : usdc(today.usdc),
    subline: fiat ? `${usdc(today.usdc)} received` : today.count ? 'received' : 'No sales yet today',
    last: lastSale
      ? `Last: ${lastSale.fiat && lastSale.fiatAmount !== null ? formatFiat(lastSale.fiat, lastSale.fiatAmount) : usdc(Number(lastSale.usdc))} at ${new Date(lastSale.paidAt ?? lastSale.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
      : '',
    updatedAt: now.getTime(),
  }
}

export async function saveSales(snapshot: SalesSnapshot): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(snapshot)).catch(() => undefined)
}

export async function loadSales(): Promise<SalesSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as SalesSnapshot) : null
  } catch {
    return null
  }
}
