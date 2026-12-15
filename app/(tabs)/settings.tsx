import { Feather } from '@expo/vector-icons'
import Constants from 'expo-constants'
import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { ScrollView, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { haptic, PressableScale } from '@/components/motion'
import { appStyles, colors, fonts, radius, TAB_BAR_SPACE } from '@/constants/app-styles'
import { AlertsCard } from '@/features/live/now-view'
import { testPaymentNotification } from '@/features/pay/open-charges'
import { FIAT_SYMBOL, type Fiat } from '@/features/pay/pay-api'
import { useSession } from '@/features/session/session-provider'
import { useAppSettings } from '@/features/settings/settings-provider'
import { ellipsify } from '@/utils/ellipsify'

const FIATS: { value: Fiat; name: string }[] = [
  { value: 'ngn', name: 'Nigerian naira' },
  { value: 'usd', name: 'US dollar' },
  { value: 'kes', name: 'Kenyan shilling' },
  { value: 'ghs', name: 'Ghanaian cedi' },
  { value: 'zar', name: 'South African rand' },
  { value: 'eur', name: 'Euro' },
  { value: 'gbp', name: 'British pound' },
  { value: 'inr', name: 'Indian rupee' },
  { value: 'brl', name: 'Brazilian real' },
  { value: 'php', name: 'Philippine peso' },
  { value: 'idr', name: 'Indonesian rupiah' },
  { value: 'mxn', name: 'Mexican peso' },
]

export default function SettingsScreen() {
  const { session, signOut } = useSession()
  const { settings, update } = useAppSettings()

  return (
    <SafeAreaView style={appStyles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={[appStyles.content, { paddingBottom: TAB_BAR_SPACE }]}>
        <Text style={[appStyles.title, { fontSize: 30 }]}>Settings</Text>

        <Section title="Wallet">
          <Row icon="credit-card" label="Address" value={session ? ellipsify(session.address, 5) : ''} onPress={() => router.push('/receive')} />
          <Row icon="download" label="Receive crypto" onPress={() => router.push('/receive')} />
        </Section>

        <Section title="Your currency">
          <Text style={[appStyles.muted, { paddingHorizontal: 16, paddingTop: 12 }]}>Shown next to dollar amounts, and used for new charges.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 16 }}>
            {FIATS.map((f) => {
              const on = settings.fiat === f.value
              return (
                <PressableScale
                  key={f.value}
                  feedback="selection"
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={f.name}
                  onPress={() => void update({ fiat: f.value })}
                  style={{
                    backgroundColor: on ? colors.text : 'transparent',
                    borderColor: on ? colors.text : colors.border,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                  }}
                >
                  <Text style={{ color: on ? colors.background : colors.muted, fontFamily: fonts.medium, fontSize: 14 }}>
                    {FIAT_SYMBOL[f.value].trim()} {f.value.toUpperCase()}
                  </Text>
                </PressableScale>
              )
            })}
          </View>
        </Section>

        <Section title="Security">
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14, minHeight: 54, paddingHorizontal: 16 }}>
            <Feather name="lock" size={18} color={colors.muted} />
            <View style={{ flex: 1, paddingVertical: 10 }}>
              <Text style={appStyles.text}>App lock</Text>
              <Text style={[appStyles.muted, { fontSize: 13 }]}>Fingerprint, face or phone PIN each time you come back to the app.</Text>
            </View>
            <Switch
              value={settings.appLock}
              onValueChange={(v) => {
                haptic('selection')
                void update({ appLock: v })
              }}
              trackColor={{ false: colors.cardRaised, true: colors.accent }}
              thumbColor={colors.text}
              accessibilityLabel="App lock"
            />
          </View>
        </Section>

        <Section title="Notifications">
          <Row
            icon="volume-2"
            label="Play the payment sound"
            onPress={() => {
              void testPaymentNotification().catch(() => undefined)
            }}
          />
        </Section>

        <AlertsCard />

        <Section title="Help">
          <Row icon="compass" label="Show the tour again" onPress={() => router.push('/onboarding')} />
        </Section>

        <Section title="About">
          <Row icon="info" label="Version" value={Constants.expoConfig?.version ?? '1.0.0'} />
          <Row icon="bar-chart" label="Token prices" value="CoinGecko API" />
          <Row icon="cpu" label="AI notes" value="Rachma" />
        </Section>

        <PressableScale
          accessibilityRole="button"
          feedback="medium"
          onPress={() => {
            haptic('medium')
            void signOut()
          }}
          style={{ alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 50 }}
        >
          <Text style={{ color: colors.text, fontFamily: fonts.medium, fontSize: 15 }}>Sign out</Text>
        </PressableScale>
        <Text style={[appStyles.muted, { color: colors.faint, textAlign: 'center' }]}>Data by CoinGecko API</Text>
      </ScrollView>
    </SafeAreaView>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={[appStyles.label, { paddingHorizontal: 4 }]}>{title}</Text>
      <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' }}>{children}</View>
    </View>
  )
}

function Row({ icon, label, value, onPress }: { icon: keyof typeof Feather.glyphMap; label: string; value?: string; onPress?: () => void }) {
  const body = (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14, minHeight: 54, paddingHorizontal: 16 }}>
      <Feather name={icon} size={18} color={colors.muted} />
      <Text style={[appStyles.text, { flex: 1 }]}>{label}</Text>
      {value ? <Text style={[appStyles.muted, appStyles.num]}>{value}</Text> : null}
      {onPress ? <Feather name="chevron-right" size={18} color={colors.faint} /> : null}
    </View>
  )
  return onPress ? (
    <PressableScale feedback="selection" scaleTo={0.99} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {body}
    </PressableScale>
  ) : (
    body
  )
}
