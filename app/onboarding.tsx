import { Feather } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { haptic } from '@/components/motion'
import { Button } from '@/components/ui'
import { appStyles, colors, fonts, radius, sideInset } from '@/constants/app-styles'
import { useAppSettings } from '@/features/settings/settings-provider'

type Slide = { icon: keyof typeof Feather.glyphMap; title: string; body: string; background: string; ink: string }

const SLIDES: Slide[] = [
  {
    icon: 'pie-chart',
    title: 'Your balance, in dollars',
    body: 'Home adds up everything in your wallet as one number in US dollars, the same as USDC, priced by CoinGecko, with your own currency next to it.',
    background: colors.card,
    ink: colors.text,
  },
  {
    icon: 'plus',
    title: 'Charge',
    body: 'Selling something? Tap Charge, type the price in your own money and show the code. The customer pays with any token; you receive USDC.',
    background: colors.brand,
    ink: colors.onBrand,
  },
  {
    icon: 'maximize',
    title: 'Pay',
    body: 'Buying? Tap Pay, scan the merchant’s code or tap their NFC tag, and pick any token you hold. It’s swapped into the exact USDC in one signature.',
    background: colors.accent,
    ink: colors.onAccent,
  },
  {
    icon: 'download',
    title: 'Receive',
    body: 'Tap your address at the top of Home to copy it, or show its QR code, to get crypto from a friend or an exchange.',
    background: colors.card,
    ink: colors.text,
  },
  {
    icon: 'bar-chart-2',
    title: 'P&L and Journal',
    body: 'See what your trading really made, tag why you bought, and get AI notes on your habits. Your currency and alerts are in Settings.',
    background: colors.card,
    ink: colors.text,
  },
]

// The first-run tour: what each part of the app does. Shown once after the
// first sign-in, and again from Settings.
export default function OnboardingScreen() {
  const { width } = useWindowDimensions()
  const { update } = useAppSettings()
  const list = useRef<FlatList<Slide>>(null)
  const [page, setPage] = useState(0)
  const last = page === SLIDES.length - 1

  async function finish() {
    haptic('success')
    await update({ toured: true })
    if (router.canGoBack()) router.back()
    else router.replace('/home')
  }

  return (
    <SafeAreaView style={appStyles.screen}>
      <View style={{ alignItems: 'flex-end', paddingHorizontal: 16, paddingTop: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => void finish()} hitSlop={12}>
          <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 15 }}>{last ? '' : 'Skip'}</Text>
        </Pressable>
      </View>
      <FlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={{ gap: 28, justifyContent: 'center', paddingHorizontal: sideInset(width, 24), width }}>
            <View
              style={{
                alignItems: 'center',
                aspectRatio: 1.15,
                backgroundColor: item.background,
                borderColor: colors.border,
                borderRadius: radius.panel,
                borderWidth: item.background === colors.card ? 1 : 0,
                justifyContent: 'center',
              }}
            >
              <Feather name={item.icon} size={96} color={item.ink} />
            </View>
            <View style={{ gap: 12 }}>
              <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: 32, letterSpacing: -0.6 }}>{item.title}</Text>
              <Text style={[appStyles.muted, { fontSize: 16, lineHeight: 24 }]}>{item.body}</Text>
            </View>
          </View>
        )}
      />
      <View style={{ gap: 18, padding: 24 }}>
        <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
          {SLIDES.map((s, i) => (
            <View key={s.title} style={{ backgroundColor: i === page ? colors.text : colors.border, borderRadius: 4, height: 8, width: i === page ? 22 : 8 }} />
          ))}
        </View>
        <Button
          title={last ? 'Get started' : 'Next'}
          onPress={() => {
            if (last) return finish()
            haptic('selection')
            list.current?.scrollToIndex({ index: page + 1 })
            setPage(page + 1)
          }}
        />
      </View>
    </SafeAreaView>
  )
}
