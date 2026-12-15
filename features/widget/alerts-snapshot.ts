import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Reading, WatchItem } from '@/features/watch/watch-store'

// What the price alerts widget shows: each watched token's price, its day's
// move, and how far the price is from the nearest alert line. Saved whenever
// the app or the background watcher reads prices.

export type AlertRow = { symbol: string; price: string; change: string; up: boolean; toLine: string }
export type AlertsSnapshot = { rows: AlertRow[]; count: number; updatedAt: number }

const KEY = 'widget.alerts'

const usd = (n: number) => (n >= 1 ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : `$${n.toPrecision(3)}`)

// The nearest price line, as the move still needed to hit it: "↑ 12% to $0.03".
export function toNearestLine(item: WatchItem, price: number | null): string {
  if (price === null || price <= 0) return ''
  const lines = [
    item.priceAbove !== undefined ? { at: item.priceAbove, up: true } : null,
    item.priceBelow !== undefined ? { at: item.priceBelow, up: false } : null,
  ].filter((l): l is { at: number; up: boolean } => !!l)
  if (!lines.length) return item.liquidityBelow !== undefined || item.holderAbove !== undefined ? 'Watching pools' : ''
  const near = lines.map((l) => ({ ...l, gap: Math.abs(l.at - price) / price })).sort((a, b) => a.gap - b.gap)[0]
  if ((near.up && price >= near.at) || (!near.up && price <= near.at)) return `Crossed ${usd(near.at)}`
  return `${near.up ? '↑' : '↓'} ${(near.gap * 100).toFixed(near.gap < 0.1 ? 1 : 0)}% to ${usd(near.at)}`
}

export function alertsOf(items: WatchItem[], readings: Reading[], now = Date.now()): AlertsSnapshot {
  const byMint = new Map(readings.map((r) => [r.mint, r]))
  const rows = items.slice(0, 3).map((item) => {
    const r = byMint.get(item.mint)
    const price = r?.priceUsd ?? null
    const change = r?.change24h ?? null
    return {
      symbol: r?.symbol || item.symbol,
      price: price === null ? '—' : usd(price),
      change: change === null ? '' : `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(1)}%`,
      up: (change ?? 0) >= 0,
      toLine: toNearestLine(item, price),
    }
  })
  return { rows, count: items.length, updatedAt: now }
}

export async function saveAlerts(snapshot: AlertsSnapshot): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(snapshot)).catch(() => undefined)
}

export async function loadAlerts(): Promise<AlertsSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as AlertsSnapshot) : null
  } catch {
    return null
  }
}
