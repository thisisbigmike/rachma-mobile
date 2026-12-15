import * as LocalAuthentication from 'expo-local-authentication'
import { PropsWithChildren, useCallback, useEffect, useRef, useState } from 'react'
import { AppState, StyleSheet, Text, View } from 'react-native'
import Svg, { G, Path, Rect } from 'react-native-svg'
import { Button } from '@/components/ui'
import { appStyles, colors, fonts } from '@/constants/app-styles'
import { BRAND, MARK } from '@/constants/brand'
import { isAwayOnPurpose, whileAway } from '@/features/lock/away'
import { useSession } from '@/features/session/session-provider'
import { useAppSettings } from '@/features/settings/settings-provider'

// The app lock: once the app leaves the screen (minimised, switched away, the
// phone locked), coming back asks for the fingerprint, face or phone PIN before
// anything shows. The screen goes blank as the app leaves, so the app switcher
// never shows a balance. Phones with no screen lock set up aren't locked.

async function canLock(): Promise<boolean> {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE
  } catch {
    return false
  }
}

export function AppLock({ children }: PropsWithChildren) {
  const { session } = useSession()
  const { settings, ready } = useAppSettings()
  const on = !!session && ready && settings.appLock
  const [locked, setLockedState] = useState(false)
  const lockedRef = useRef(false)
  const setLocked = useCallback((v: boolean) => {
    lockedRef.current = v
    setLockedState(v)
  }, [])
  const [error, setError] = useState<string | null>(null)
  const checking = useRef(false)
  const opened = useRef(false)

  const unlock = useCallback(async () => {
    if (checking.current) return
    checking.current = true
    setError(null)
    try {
      const result = await whileAway(() =>
        LocalAuthentication.authenticateAsync({ promptMessage: `Unlock ${BRAND.name}`, disableDeviceFallback: false }),
      )
      if (result.success) setLocked(false)
      else if (result.error !== 'user_cancel' && result.error !== 'system_cancel') setError('That didn’t match. Try again.')
    } finally {
      checking.current = false
    }
  }, [setLocked])

  // Locked from the start when the app opens signed in.
  useEffect(() => {
    if (!on || opened.current) return
    opened.current = true
    void canLock().then((yes) => {
      if (!yes) return
      setLocked(true)
      void unlock()
    })
  }, [on, unlock, setLocked])

  useEffect(() => {
    if (!on) return
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' && !isAwayOnPurpose()) {
        void canLock().then((yes) => yes && setLocked(true))
      }
      if (state === 'active' && !isAwayOnPurpose() && lockedRef.current) void unlock()
    })
    return () => sub.remove()
  }, [on, unlock, setLocked])

  return (
    <>
      {children}
      {on && locked ? (
        <View style={[StyleSheet.absoluteFill, appStyles.screen, { alignItems: 'center', gap: 20, justifyContent: 'center', padding: 32 }]}>
          <Svg width={72} height={72} viewBox="0 0 256 256">
            <Rect width={256} height={256} rx={56} fill={colors.brand} />
            <G transform="translate(128 128) scale(0.68) translate(-128 -128) translate(-7 -8)">
              <Path d={MARK} fill={colors.onBrand} />
            </G>
          </Svg>
          <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: 22 }}>{BRAND.name} is locked</Text>
          <Text style={[appStyles.muted, { textAlign: 'center' }]}>Use your fingerprint, face or phone PIN to open it.</Text>
          {error ? <Text style={[appStyles.muted, appStyles.textDanger]}>{error}</Text> : null}
          <View style={{ alignSelf: 'stretch' }}>
            <Button title="Unlock" onPress={unlock} />
          </View>
        </View>
      ) : null}
    </>
  )
}
