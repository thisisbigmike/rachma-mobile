import { SeekerConnectButton } from '@solana-mobile/seeker-connect-react-native'
import { Redirect } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Appear, GrowBar, haptic } from '@/components/motion'
import { DataByCoinGecko } from '@/components/ui'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import { BRAND } from '@/constants/brand'
import { useSession } from '@/features/session/session-provider'
import { formatError } from '@/utils/format-error'

const STEPS = [
  ['Sign in with your wallet', 'One signature proves the wallet is yours. It costs nothing and moves no funds.'],
  [
    'Every trade priced',
    'Each swap gets its USD value at the moment it happened, from CoinGecko, even for tokens it doesn’t list.',
  ],
  ['Profit and loss on your home screen', 'A widget and move alerts show what your holdings are doing, and why.'],
  [
    'Learn from your own trades',
    'Tag why you bought. AI notes through Rachma show which habits make or lose you money.',
  ],
]

// An illustration of the report, so people see what they get before signing in.
const EXAMPLE = [12, 20, -8, 30, 18, -14, 26, 40, -6, 22, 34, 46]

export default function WelcomeScreen() {
  const { ready, session, signIn } = useSession()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!ready) return <ActivityIndicator style={{ backgroundColor: colors.background, flex: 1 }} color={colors.accent} />
  if (session) return <Redirect href="/report" />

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
      <ScrollView contentContainerStyle={[appStyles.content, { flexGrow: 1, gap: 18, justifyContent: 'center' }]}>
        <Appear index={0} style={appStyles.stack}>
          <Text style={[appStyles.label, { color: colors.accent }]}>{BRAND.name}</Text>
          <Text style={[appStyles.title, { fontSize: 34, letterSpacing: -0.7, lineHeight: 40 }]}>
            What did your Solana trading really make?
          </Text>
          <Text style={appStyles.muted}>{BRAND.tagline}</Text>
        </Appear>

        <Appear index={1}>
          <View style={[appStyles.card, { gap: 10 }]}>
            <View style={appStyles.row}>
              <Text style={appStyles.label}>{'Realized P&L'}</Text>
              <Text style={[appStyles.muted, { color: colors.faint }]}>Example</Text>
            </View>
            <Text
              style={[
                appStyles.num,
                { color: colors.accent, fontSize: 32, fontFamily: fonts.semibold, letterSpacing: -0.5 },
              ]}
            >
              +$2,418.60
            </Text>
            <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: 5, height: 46 }}>
              {EXAMPLE.map((v, i) => (
                <View key={i} style={{ flex: 1, height: 46, justifyContent: 'flex-end' }}>
                  <GrowBar index={i} height={Math.abs(v)} color={v > 0 ? colors.accent : colors.brandHover} />
                </View>
              ))}
            </View>
          </View>
        </Appear>

        {STEPS.map(([title, body], i) => (
          <Appear key={title} index={i + 2} style={{ flexDirection: 'row', gap: 14 }}>
            <View
              style={{
                alignItems: 'center',
                backgroundColor: colors.brand,
                borderRadius: radius.pill,
                height: 28,
                justifyContent: 'center',
                width: 28,
              }}
            >
              <Text style={{ color: colors.onBrand, fontFamily: fonts.semibold }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={appStyles.heading}>{title}</Text>
              <Text style={appStyles.muted}>{body}</Text>
            </View>
          </Appear>
        ))}

        <Appear index={7} style={appStyles.stack}>
          <SeekerConnectButton
            variant="sign-in"
            theme="dark"
            enabled={!busy}
            onPress={() => void start()}
            style={{ height: 56 }}
          />
          {busy ? <Text style={[appStyles.muted, { textAlign: 'center' }]}>Waiting for your wallet…</Text> : null}
          {error ? <Text style={[appStyles.muted, appStyles.textDanger, { textAlign: 'center' }]}>{error}</Text> : null}
        </Appear>
        <DataByCoinGecko />
      </ScrollView>
    </SafeAreaView>
  )
}
