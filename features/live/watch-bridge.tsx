import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { useJournal } from '@/features/journal/journal-provider'
import { REASONS, type Reason } from '@/features/pnl/pnl-engine'
import { useSession } from '@/features/session/session-provider'
import { checkOnce, ensureWatching, setUpNotifications } from '@/features/live/watcher'

Notifications.setNotificationHandler({
  // With the app open, payments and price alerts still ring; the rest stay quiet.
  handleNotification: async (n) => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: ['payment', 'price'].includes((n.request.content.data as { kind?: string } | undefined)?.kind ?? ''),
    shouldSetBadge: false,
  }),
})

const isReason = (x: string): x is Reason => (REASONS as readonly string[]).includes(x)

// Connects the background watcher to the open app: sets up notification
// channels, keeps the watcher scheduled, runs one check on open, and answers
// taps on notifications (a reason button tags the buy; the body opens its tab).
export function WatchBridge() {
  const signedIn = !!useSession().session
  const { tag } = useJournal()

  useEffect(() => {
    if (!signedIn) return
    void setUpNotifications()
      .then(ensureWatching)
      .then(checkOnce)
      .catch(() => undefined)
  }, [signedIn])

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as { signature?: string; screen?: string }
      const action = response.actionIdentifier
      if (data.signature && isReason(action)) void tag(data.signature, action)
      if (data.screen === 'alerts') router.navigate('/alerts')
      else if (data.screen === 'journal' || data.screen === 'now') {
        router.navigate(data.screen === 'journal' ? '/journal' : '/home')
      }
    })
    return () => sub.remove()
  }, [tag])

  return null
}
