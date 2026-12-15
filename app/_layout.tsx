import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { colors, fonts } from '@/constants/app-styles'

// Keep the splash screen up until the fonts are ready, so text never jumps.
SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  })
  const ready = fontsLoaded || !!fontError

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined)
  }, [ready])

  if (!ready) return null
  return (
    <AppProviders>
      <Stack
        screenOptions={{
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontFamily: fonts.semibold },
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade', headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade', headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade', headerShown: false }} />
        <Stack.Screen name="receive" options={{ title: 'Receive' }} />
        <Stack.Screen name="alerts" options={{ title: 'Price alerts' }} />
        <Stack.Screen name="activity" options={{ title: 'Transactions' }} />
        <Stack.Screen name="charge" options={{ title: 'Charge' }} />
        <Stack.Screen name="pay" options={{ title: 'Pay' }} />
        <Stack.Screen name="ledger" options={{ title: 'Ledger' }} />
        <Stack.Screen name="receipt" options={{ title: 'Receipt' }} />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
