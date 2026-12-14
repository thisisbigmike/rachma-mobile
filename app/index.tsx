import { Feather } from '@expo/vector-icons'
import { SeekerConnectButton } from '@solana-mobile/seeker-connect-react-native'
import { Redirect } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import Svg, { G, Path, Rect } from 'react-native-svg'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Appear, haptic } from '@/components/motion'
import { appStyles, colors, fonts, MAX_WIDTH, radius, sideInset } from '@/constants/app-styles'
import { BRAND } from '@/constants/brand'
import { useSession } from '@/features/session/session-provider'
import { useAppSettings } from '@/features/settings/settings-provider'
import { formatError } from '@/utils/format-error'

const FEATURES: [keyof typeof Feather.glyphMap, string, string][] = [
  ['plus', 'Charge in your own money', 'Type a price in naira, shillings or dollars. You get exact USDC.'],
  ['maximize', 'Pay with whatever you hold', 'Scan a code or tap a tag. Any token, one signature.'],
  ['download', 'Receive from anyone', 'Copy your address or show its QR code.'],
  ['bar-chart-2', 'See what your trading made', 'Profit and loss, a home-screen widget and AI notes.'],
]

// The Rachma mark: an R with a dot, pearl on crimson.
const MARK = 'M60 36H100V220H60Z M60 36H140A56 56 0 0 1 140 148H60Z M112 92A22 22 0 1 0 156 92A22 22 0 1 0 112 92Z M128.1 119.9L190.1 181.9L161.9 210.1L99.9 148.1Z M158 204A26 26 0 1 1 210 204A26 26 0 1 1 158 204Z'

export default function WelcomeScreen() {
  const { width } = useWindowDimensions()
  const { ready, session, signIn } = useSession()
  const settings = useAppSettings()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!ready || !settings.ready) return <ActivityIndicator style={{ backgroundColor: colors.background, flex: 1 }} color={colors.accent} />
  if (session) return <Redirect href={settings.settings.toured ? '/home' : '/onboarding'} />

  async function start() {
    setBusy(true)
    setError(null)
    haptic('medium')
    try {
      await signIn()
      haptic('success')
    } catch (e) {
      haptic('error')
      setError(formatError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={appStyles.screen}>
      <ScrollView contentContainerStyle={{ alignSelf: 'center', gap: 26, maxWidth: MAX_WIDTH, padding: 20, paddingBottom: 32, width: '100%' }}>
        <Appear index={0} style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <Svg width={44} height={44} viewBox="0 0 256 256">
            <Rect width={256} height={256} rx={56} fill={colors.brand} />
            <G transform="translate(128 128) scale(0.68) translate(-128 -128) translate(-7 -8)">
              <Path d={MARK} fill={colors.onBrand} />
            </G>
          </Svg>
          <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: 22 }}>{BRAND.name}</Text>
        </Appear>

        <Appear index={1} style={{ gap: 12 }}>
          <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: 40, letterSpacing: -1, lineHeight: 46 }}>
            Pay with any token.{'\n'}
            <Text style={{ color: colors.accent }}>Get paid in USDC.</Text>
          </Text>
          <Text style={[appStyles.muted, { fontSize: 16, lineHeight: 24 }]}>
            A wallet for Solana Seeker that turns any token into a payment, and shows what your trading really made.
          </Text>
        </Appear>

        <Appear index={2}>
          <View style={{ borderRadius: radius.panel, overflow: 'hidden' }}>
            <View style={{ backgroundColor: colors.brand, gap: 4, padding: 20 }}>
              <Text style={[appStyles.label, { color: 'rgba(242,241,237,0.7)' }]}>Merchant charges</Text>
              <Text style={{ color: colors.onBrand, fontFamily: fonts.semibold, fontSize: 30, letterSpacing: -0.5 }}>₦5,000</Text>
            </View>
            <View style={{ alignItems: 'center', backgroundColor: colors.card, flexDirection: 'row', gap: 12, padding: 20 }}>
              <Feather name="arrow-down" size={20} color={colors.muted} />
              <Text style={[appStyles.text, { flex: 1 }]}>Customer pays with SOL, BONK, USDT or any token they hold</Text>
            </View>
            <View style={{ backgroundColor: colors.accent, gap: 4, padding: 20 }}>
              <Text style={[appStyles.label, { color: 'rgba(22,22,22,0.6)' }]}>Merchant receives</Text>
              <Text style={{ color: colors.onAccent, fontFamily: fonts.semibold, fontSize: 30, letterSpacing: -0.5 }}>Exact USDC</Text>
            </View>
          </View>
        </Appear>

        <View style={{ gap: 18 }}>
          {FEATURES.map(([icon, title, body], i) => (
            <Appear key={title} index={i + 3} style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}>
              <View style={{ alignItems: 'center', backgroundColor: colors.card, borderColor: colors.border, borderRadius: 14, borderWidth: 1, height: 48, justifyContent: 'center', width: 48 }}>
                <Feather name={icon} size={20} color={colors.text} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={appStyles.heading}>{title}</Text>
                <Text style={appStyles.muted}>{body}</Text>
              </View>
            </Appear>
          ))}
        </View>
      </ScrollView>

      <View style={{ backgroundColor: colors.background, borderColor: colors.border, borderTopWidth: 1, gap: 10, paddingBottom: 12, paddingHorizontal: sideInset(width, 20), paddingTop: 14 }}>
        <SeekerConnectButton variant="sign-in" theme="dark" enabled={!busy} onPress={() => void start()} style={{ height: 56 }} />
        {error ? <Text style={[appStyles.muted, appStyles.textDanger, { textAlign: 'center' }]}>{error}</Text> : null}
        <Text style={[appStyles.muted, { color: colors.faint, fontSize: 12, textAlign: 'center' }]}>
          {busy ? 'Waiting for your wallet…' : 'One signature proves the wallet is yours. No funds move.'} · Data by CoinGecko API
        </Text>
      </View>
    </SafeAreaView>
  )
}
