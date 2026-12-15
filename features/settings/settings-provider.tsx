import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Fiat } from '@/features/pay/pay-api'

// The app's own settings, kept on the phone: the local currency shown next to
// dollar amounts and used for new charges, and whether the tour was seen.

export type AppSettings = { fiat: Fiat; toured: boolean; hideBalance: boolean; appLock: boolean }
const KEY = 'app.settings'
const DEFAULTS: AppSettings = { fiat: 'ngn', toured: false, hideBalance: false, appLock: true }

type Value = { settings: AppSettings; ready: boolean; update: (patch: Partial<AppSettings>) => Promise<void> }
const SettingsContext = createContext<Value>({ settings: DEFAULTS, ready: false, update: async () => undefined })

export function useAppSettings() {
  return useContext(SettingsContext)
}

export function SettingsProvider({ children }: PropsWithChildren) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setSettings({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<AppSettings>) }))
      .catch(() => undefined)
      .finally(() => setReady(true))
  }, [])

  const update = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch }
      void AsyncStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const value = useMemo(() => ({ settings, ready, update }), [settings, ready, update])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}
