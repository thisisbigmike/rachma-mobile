import { requestWidgetUpdate } from 'react-native-android-widget'
import { PnlWidget } from '@/features/widget/pnl-widget'
import { saveSnapshot, type WidgetSnapshot } from '@/features/widget/widget-snapshot'

// Saves new numbers and redraws any widget on the home screen with them.
export async function updateWidget(snapshot: WidgetSnapshot): Promise<void> {
  await saveSnapshot(snapshot)
  await requestWidgetUpdate({
    widgetName: 'Pnl',
    renderWidget: () => <PnlWidget snapshot={snapshot} />,
    widgetNotFound: () => undefined,
  }).catch(() => undefined)
}
