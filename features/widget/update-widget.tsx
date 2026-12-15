import { requestWidgetUpdate } from 'react-native-android-widget'
import { loadLedger } from '@/features/pay/ledger'
import { alertsOf, saveAlerts } from '@/features/widget/alerts-snapshot'
import { AlertsWidget } from '@/features/widget/alerts-widget'
import type { Reading, WatchItem } from '@/features/watch/watch-store'
import { PnlWidget } from '@/features/widget/pnl-widget'
import { QuickWidget } from '@/features/widget/quick-widget'
import { SalesWidget } from '@/features/widget/sales-widget'
import { salesOf, saveSales } from '@/features/widget/sales-snapshot'
import { balanceHidden, saveSnapshot, type WidgetSnapshot } from '@/features/widget/widget-snapshot'

// Saves new numbers and redraws any widget on the home screen with them.
export async function updateWidget(snapshot: WidgetSnapshot): Promise<void> {
  await saveSnapshot(snapshot)
  await requestWidgetUpdate({
    widgetName: 'Pnl',
    renderWidget: () => <PnlWidget snapshot={snapshot} />,
    widgetNotFound: () => undefined,
  }).catch((e: unknown) => console.warn('Widget update failed', e))
  await updateQuickWidget(snapshot)
}

// Redraws the Quick widget, for a new balance or when the balance is hidden or shown.
export async function updateQuickWidget(snapshot: WidgetSnapshot | null, hiddenNow?: boolean): Promise<void> {
  const hidden = hiddenNow ?? (await balanceHidden())
  await requestWidgetUpdate({
    widgetName: 'Quick',
    renderWidget: () => <QuickWidget snapshot={snapshot} hidden={hidden} />,
    widgetNotFound: () => undefined,
  }).catch((e: unknown) => console.warn('Widget update failed', e))
}

// Recounts today's sales from the wallet's ledger and redraws the sales widget.
export async function updateSalesWidget(wallet: string): Promise<void> {
  const snapshot = salesOf(await loadLedger(wallet))
  await saveSales(snapshot)
  await requestWidgetUpdate({
    widgetName: 'Sales',
    renderWidget: () => <SalesWidget snapshot={snapshot} />,
    widgetNotFound: () => undefined,
  }).catch((e: unknown) => console.warn('Widget update failed', e))
}

// Redraws the price alerts widget from the latest prices of the watched tokens.
export async function updateAlertsWidget(items: WatchItem[], readings: Reading[]): Promise<void> {
  const snapshot = alertsOf(items, readings)
  await saveAlerts(snapshot)
  await requestWidgetUpdate({
    widgetName: 'Alerts',
    renderWidget: () => <AlertsWidget snapshot={snapshot} />,
    widgetNotFound: () => undefined,
  }).catch((e: unknown) => console.warn('Widget update failed', e))
}
