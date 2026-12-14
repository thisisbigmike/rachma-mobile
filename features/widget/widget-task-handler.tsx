import type { WidgetTaskHandlerProps } from 'react-native-android-widget'
import { PnlWidget } from '@/features/widget/pnl-widget'
import { loadSnapshot } from '@/features/widget/widget-snapshot'

// Android asks for the widget's layout when it's added, resized, or due for its
// periodic update; it's drawn from the last saved snapshot.
export async function widgetTaskHandler({ widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return
  renderWidget(<PnlWidget snapshot={await loadSnapshot()} />)
}
