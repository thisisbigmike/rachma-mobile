import './polyfill'
import { registerWidgetTaskHandler } from 'react-native-android-widget'
import 'expo-router/entry'
import { widgetTaskHandler } from './features/widget/widget-task-handler'
// Registers the background watcher task before the app renders.
import './features/live/watcher'

// Android draws the home-screen widget through this handler, even when the app is closed.
registerWidgetTaskHandler(widgetTaskHandler)
