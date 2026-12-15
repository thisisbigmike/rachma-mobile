import type { WidgetTaskHandlerProps } from 'react-native-android-widget'
import { loadAlerts } from '@/features/widget/alerts-snapshot'
import { AlertsWidget } from '@/features/widget/alerts-widget'
import { PnlWidget } from '@/features/widget/pnl-widget'
import { QuickWidget } from '@/features/widget/quick-widget'
import { SalesWidget } from '@/features/widget/sales-widget'
import { loadSales } from '@/features/widget/sales-snapshot'
import { balanceHidden, loadSnapshot } from '@/features/widget/widget-snapshot'

// Android asks for a widget's layout when it's added, resized, or due for its
// periodic update; each is drawn from its last saved snapshot.
export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return
  if (widgetInfo.widgetName === 'Alerts') renderWidget(<AlertsWidget snapshot={await loadAlerts()} />)
  else if (widgetInfo.widgetName === 'Quick') renderWidget(<QuickWidget snapshot={await loadSnapshot()} hidden={await balanceHidden()} />)
  else if (widgetInfo.widgetName === 'Sales') renderWidget(<SalesWidget snapshot={await loadSales()} />)
  else renderWidget(<PnlWidget snapshot={await loadSnapshot()} />)
}
