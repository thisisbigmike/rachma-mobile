import AsyncStorage from '@react-native-async-storage/async-storage'
import * as BackgroundTask from 'expo-background-task'
import * as Notifications from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { AppConfig } from '@/constants/app-config'
import type { History } from '@/features/history/history-types'
import { buysIn, loadAsked, loadJournal, markAsked } from '@/features/journal/journal-store'
import { movedEnough, whatMoved, withUnrealized } from '@/features/live/live-engine'
import type { Holdings } from '@/features/live/live-types'
import { chargeStatus } from '@/features/pay/pay-api'
import { checkOpenCharges, PAYMENT_SOUND, PAYMENTS_CHANNEL } from '@/features/pay/open-charges'
import { summarize } from '@/features/pnl/pnl-engine'
import { storedSession, type Session } from '@/features/session/session-provider'
import { updateAlertsWidget, updateWidget } from '@/features/widget/update-widget'
import { due, hasHolderRule, loadWatchlist, saveWatchlist, type Reading } from '@/features/watch/watch-store'
import { snapshotOf } from '@/features/widget/widget-snapshot'
import { whileAway } from '@/features/lock/away'
import { formatAmount, formatUsd } from '@/utils/format-usd'

// The background watcher. About every 15 minutes (Android decides exactly when)
// it tells a merchant about charges paid while the app was closed, refreshes
// the widget, tells the user when a holding moved a lot and why, and asks
// "why did you buy?" after new buys, with one-tap answers.

export const WATCH_TASK = 'holdings-watch'
export const WHY_CATEGORY = 'why-did-you-buy'
// Android shows at most three buttons on a notification; the app has the rest.
export const QUICK_REASONS = ['Chart', 'Tip', 'FOMO'] as const

export type WatchSettings = { alerts: boolean; thresholdPct: number }
const SETTINGS_KEY = 'watch.settings'
const ALERTED_KEY = 'watch.alerted'
const ALERT_GAP_MS = 6 * 60 * 60 * 1000
const ASK_WINDOW_S = 3 * 24 * 60 * 60

export async function loadSettings(): Promise<WatchSettings> {
  try {
    return { alerts: false, thresholdPct: 10, ...JSON.parse((await AsyncStorage.getItem(SETTINGS_KEY)) ?? '{}') }
  } catch {
    return { alerts: false, thresholdPct: 10 }
  }
}

async function get<T>(path: string, session: Session): Promise<T> {
  const res = await fetch(AppConfig.apiUrl + path, { headers: { authorization: `Bearer ${session.token}` } })
  if (!res.ok) throw new Error(`${path} returned ${res.status}`)
  return (await res.json()) as T
}

const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`

// One pass of the watcher. Also run when the app opens, so nothing waits 15 minutes.
// The app opening and the background task can both start a check at once;
// they share one run, so no alert is sent twice.
let running: Promise<void> | null = null

export function checkOnce(): Promise<void> {
  running ??= runCheck().finally(() => {
    running = null
  })
  return running
}

async function runCheck(): Promise<void> {
  const session = await storedSession()
  if (!session) return
  await checkOpenCharges((reference) => chargeStatus(session, reference)).catch(() => undefined)
  const settings = await loadSettings()
  const [holdings, history] = await Promise.all([
    get<Holdings>('/holdings', session),
    get<History>('/history', session).catch(() => null),
  ])
  const year = history ? summarize(history.events, new Date().getUTCFullYear()) : null
  const live = withUnrealized(holdings.holdings, year?.positions ?? [])
  await updateWidget(snapshotOf(live, year?.net ?? null))
  await checkWatchlist(session).catch(() => undefined)
  if (!settings.alerts) return

  // Moves: at most one alert per token every six hours.
  const alerted = JSON.parse((await AsyncStorage.getItem(ALERTED_KEY)) ?? '{}') as Record<string, number>
  for (const h of holdings.holdings) {
    if (!movedEnough(h, settings.thresholdPct) || Date.now() - (alerted[h.mint] ?? 0) < ALERT_GAP_MS) continue
    const lines = whatMoved(h)
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${h.symbol} ${signed(h.change24h ?? h.change1h ?? 0)} · ${formatUsd(h.valueUsd)} held`,
        body: lines.length ? lines.join(' · ') : 'Open to see what moved it.',
        data: { mint: h.mint, screen: 'now' },
      },
      trigger: { channelId: 'moves' },
    })
    alerted[h.mint] = Date.now()
  }
  await AsyncStorage.setItem(ALERTED_KEY, JSON.stringify(alerted))

  // New buys: ask why, once each, for buys from the last three days.
  if (!history) return
  const journal = await loadJournal(session.address)
  const asked = new Set(await loadAsked(session.address))
  const fresh = buysIn(history.events)
    .filter((b) => b.timestamp > Date.now() / 1000 - ASK_WINDOW_S && !journal[b.signature] && !asked.has(b.signature))
    .slice(0, 3)
  for (const b of fresh) {
    const symbol = history.tokens[b.mint]?.symbol ?? 'a token'
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `You bought ${formatAmount(b.amount)} ${symbol}${b.usd === null ? '' : ` (${formatUsd(b.usd)})`}`,
        body: 'Why? Tag it now and see later which reasons make you money.',
        categoryIdentifier: WHY_CATEGORY,
        data: { signature: b.signature, screen: 'journal' },
      },
      trigger: { channelId: 'journal' },
    })
  }
  await markAsked(
    session.address,
    fresh.map((b) => b.signature),
  )
}

// Price alerts on any token: one notification per crossed line, at most every six hours.
async function checkWatchlist(session: Session): Promise<void> {
  const items = await loadWatchlist()
  if (!items.length) return
  const mints = items.map((i) => i.mint).join(',')
  const holders = items.filter(hasHolderRule).map((i) => i.mint).join(',')
  const { readings } = await get<{ readings: Reading[] }>(`/watch/read?mints=${mints}&holders=${holders}`, session)
  await updateAlertsWidget(items, readings)
  const byMint = new Map(readings.map((r) => [r.mint, r]))
  let changed = false
  for (const item of items) {
    const r = byMint.get(item.mint)
    if (!r) continue
    for (const c of due(item, r)) {
      await Notifications.scheduleNotificationAsync({
        content: { title: c.title, body: c.body, data: { mint: item.mint, screen: 'alerts', kind: 'price' } },
        trigger: { channelId: 'price' },
      })
      item.fired = { ...item.fired, [c.rule]: Date.now() }
      changed = true
    }
  }
  if (changed) await saveWatchlist(items)
}

TaskManager.defineTask(WATCH_TASK, async () => {
  try {
    await checkOnce()
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

// Channels and the reply buttons. Safe to call on every launch.
export async function setUpNotifications(): Promise<void> {
  // Android fixes a channel's sound when it's created, so the chime has its own
  // channel and the first, silent one is removed.
  await Notifications.deleteNotificationChannelAsync('payments').catch(() => undefined)
  await Notifications.setNotificationChannelAsync(PAYMENTS_CHANNEL, {
    name: 'Payments received',
    importance: Notifications.AndroidImportance.MAX,
    lightColor: '#b38f6f',
    sound: PAYMENT_SOUND,
    vibrationPattern: [0, 120, 80, 220],
  })
  await Notifications.setNotificationChannelAsync('moves', {
    name: 'Big moves in your holdings',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#b38f6f',
  })
  await Notifications.setNotificationChannelAsync('price', {
    name: 'Price alerts',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#b38f6f',
  })
  await Notifications.setNotificationChannelAsync('journal', {
    name: 'Why did you buy?',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#b38f6f',
  })
  await Notifications.setNotificationCategoryAsync(
    WHY_CATEGORY,
    QUICK_REASONS.map((r) => ({ identifier: r, buttonTitle: r, options: { opensAppToForeground: true } })),
  )
}

// Turns alerts on (asking for notification permission) or off, and keeps the
// watcher scheduled either way so the widget stays fresh.
export async function setAlerts(settings: WatchSettings): Promise<boolean> {
  if (settings.alerts) {
    const { granted } = await whileAway(() => Notifications.requestPermissionsAsync())
    if (!granted) return false
  }
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  await ensureWatching()
  return true
}

export async function ensureWatching(): Promise<void> {
  if (!(await TaskManager.isTaskRegisteredAsync(WATCH_TASK))) {
    await BackgroundTask.registerTaskAsync(WATCH_TASK, { minimumInterval: 15 })
  }
}
