import AsyncStorage from '@react-native-async-storage/async-storage'
import type { LiveSummary } from '@/features/live/live-engine'

// The numbers the home-screen widget shows, saved whenever the app or the
// background watcher loads holdings, so the widget can draw without a network call.

export type WidgetSnapshot = {
  value: number
  // The holdings' change in USD over the last 24 hours.
  change24h: number
  unrealized: number | null
  // This calendar year's realized profit and loss, when the history is loaded.
  realized: number | null
  movers: { symbol: string; change24h: number }[]
  updatedAt: number
}

const KEY = 'widget.snapshot'

export function snapshotOf(summary: LiveSummary, realized: number | null = null): WidgetSnapshot {
  const change24h = summary.rows.reduce((sum, r) => {
    if (r.valueUsd === null || r.change24h === null) return sum
    return sum + r.valueUsd - r.valueUsd / (1 + r.change24h / 100)
  }, 0)
  const movers = summary.rows
    .filter((r) => r.change24h !== null && (r.valueUsd ?? 0) >= 1)
    .sort((a, b) => Math.abs(b.change24h!) - Math.abs(a.change24h!))
    .slice(0, 3)
    .map((r) => ({ symbol: r.symbol, change24h: r.change24h! }))
  return {
    value: summary.value,
    change24h,
    unrealized: summary.covered ? summary.unrealized : null,
    realized,
    movers,
    updatedAt: Date.now(),
  }
}

export async function saveSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(snapshot)).catch(() => undefined)
}

// The app's "hide balance" setting, which the Quick widget follows too.
export async function balanceHidden(): Promise<boolean> {
  try {
    return !!(JSON.parse((await AsyncStorage.getItem('app.settings')) ?? '{}') as { hideBalance?: boolean }).hideBalance
  } catch {
    return false
  }
}

export async function loadSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as WidgetSnapshot) : null
  } catch {
    return null
  }
}
