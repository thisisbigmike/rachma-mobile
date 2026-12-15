import { Feather } from '@expo/vector-icons'
import * as Clipboard from 'expo-clipboard'
import { useQuery } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Appear, CountUp, haptic, PressableScale, Skeleton } from '@/components/motion'
import { Card, DataByCoinGecko } from '@/components/ui'
import { appStyles, colors, fonts, radius, sideInset, TAB_BAR_HEIGHT, TAB_BAR_SPACE } from '@/constants/app-styles'
import { useHistory } from '@/features/history/use-history'
import { withUnrealized } from '@/features/live/live-engine'
import { HoldingRow } from '@/features/live/now-view'
import { useHoldings } from '@/features/live/use-holdings'
import { loadLedger } from '@/features/pay/ledger'
import { LedgerRow } from '@/features/pay/ledger-row'
import { nfcAvailable } from '@/features/pay/nfc'
import { formatFiat, getRates } from '@/features/pay/pay-api'
import { summarize } from '@/features/pnl/pnl-engine'
import { useSession } from '@/features/session/session-provider'
import { useAppSettings } from '@/features/settings/settings-provider'
import { updateQuickWidget, updateSalesWidget, updateWidget } from '@/features/widget/update-widget'
import { snapshotOf } from '@/features/widget/widget-snapshot'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { formatGain } from '@/utils/format-usd'

// Small balances keep their cents and fractions of a cent, as wallets show them.
const balance = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: n < 1 ? 4 : 2, maximumFractionDigits: n < 1 ? 4 : 2 })}`

// Home: the wallet's total in dollars (USDC), quick actions, its tokens, and
// the two things Rachma is for, Charge and Pay, at the bottom.
export default function HomeScreen() {
  const { session } = useSession()
  const { settings, update } = useAppSettings()
  const [copied, setCopied] = useState(false)
  const hidden = settings.hideBalance
  const mask = (text: string) => (hidden ? '••••' : text)
  const insets = useSafeAreaInsets()
  const side = sideInset(useWindowDimensions().width)
  const holdings = useHoldings()
  const history = useHistory()
  const rates = useQuery({ queryKey: ['pay-rates'], queryFn: () => getRates(session!), enabled: !!session, staleTime: 60_000 })
  // The latest Rachma payments, recounted whenever Home comes back into view.
  const ledger = useQuery({ queryKey: ['ledger', session?.address], queryFn: () => loadLedger(session!.address), enabled: !!session })
  const { refetch: refetchLedger } = ledger
  useFocusEffect(
    useCallback(() => {
      void refetchLedger()
    }, [refetchLedger]),
  )
  useEffect(() => {
    if (session) void updateSalesWidget(session.address)
  }, [session, ledger.data])
  const [nfc, setNfc] = useState(false)
  useEffect(() => {
    void nfcAvailable().then(setNfc)
  }, [])

  const year = useMemo(() => (history.data ? summarize(history.data.events, new Date().getUTCFullYear()) : null), [history.data])
  const live = useMemo(() => (holdings.data ? withUnrealized(holdings.data.holdings, year?.positions ?? []) : null), [holdings.data, year])
  const snapshot = useMemo(() => (live ? snapshotOf(live, year?.net ?? null) : null), [live, year])
  useEffect(() => {
    if (snapshot) void updateWidget(snapshot)
  }, [snapshot])
  // The Quick widget hides the balance whenever Home does.
  useEffect(() => {
    void updateQuickWidget(snapshot, hidden)
  }, [snapshot, hidden])

  if (!session) return null
  const value = live?.value ?? 0
  const change = snapshot?.change24h ?? 0
  const changePct = value - change > 0 ? (change / (value - change)) * 100 : 0
  // What the wallet would fetch in local money: the P2P sell rate.
  const local = rates.data?.local[settings.fiat]
  const rate = local?.sell
  const pillsBottom = Math.max(insets.bottom, 12) + TAB_BAR_HEIGHT + 12

  return (
    <SafeAreaView style={appStyles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={[appStyles.content, { paddingBottom: TAB_BAR_SPACE + 80 }]}
        refreshControl={
          <RefreshControl
            refreshing={holdings.isRefetching}
            onRefresh={() => {
              haptic('light')
              void holdings.refetch()
            }}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        <View style={appStyles.row}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
            <PressableScale feedback="selection" onPress={() => router.push('/receive')} accessibilityLabel="Receive">
              <View style={{ alignItems: 'center', backgroundColor: colors.brand, borderRadius: 22, height: 44, justifyContent: 'center', width: 44 }}>
                <Text style={{ color: colors.onBrand, fontFamily: fonts.semibold, fontSize: 18 }}>{session.address.slice(0, 1)}</Text>
              </View>
            </PressableScale>
            {/* Copies only: no navigation. */}
            <PressableScale
              feedback="selection"
              accessibilityLabel="Copy wallet address"
              onPress={async () => {
                await Clipboard.setStringAsync(session.address)
                haptic('success')
                setCopied(true)
                setTimeout(() => setCopied(false), 1800)
              }}
              style={{ alignItems: 'center', backgroundColor: colors.card, borderColor: copied ? colors.accent : colors.border, borderRadius: radius.pill, borderWidth: 1, flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 9 }}
            >
              <Text style={[appStyles.text, appStyles.num, { fontSize: 15 }]}>{copied ? 'Copied' : ellipsify(session.address, 4)}</Text>
              <Feather name={copied ? 'check' : 'copy'} size={14} color={copied ? colors.accent : colors.muted} />
            </PressableScale>
          </View>
          <PressableScale
            feedback="selection"
            onPress={() => router.push('/pay')}
            accessibilityLabel="Scan to pay"
            style={{ alignItems: 'center', backgroundColor: colors.card, borderColor: colors.border, borderRadius: 22, borderWidth: 1, height: 44, justifyContent: 'center', width: 44 }}
          >
            <Feather name="maximize" size={18} color={colors.text} />
          </PressableScale>
        </View>

        <Appear index={0} style={{ gap: 6, paddingVertical: 10 }}>
          {holdings.isPending ? (
            <>
              <Skeleton width={200} height={48} radius={radius.control} />
              <Skeleton width={150} height={16} />
            </>
          ) : (
            <>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
                {hidden ? (
                  <Text style={[appStyles.num, { color: colors.text, flexShrink: 1, fontFamily: fonts.semibold, fontSize: 48, letterSpacing: 2 }]}>••••••</Text>
                ) : (
                  <CountUp value={value} format={balance} style={[appStyles.num, { color: colors.text, fontFamily: fonts.semibold, fontSize: 48, letterSpacing: -1.5 }]} />
                )}
                <PressableScale
                  feedback="selection"
                  hitSlop={12}
                  accessibilityLabel={hidden ? 'Show balance' : 'Hide balance'}
                  onPress={() => void update({ hideBalance: !hidden })}
                >
                  <Feather name={hidden ? 'eye-off' : 'eye'} size={22} color={colors.muted} />
                </PressableScale>
              </View>
              <Text style={[appStyles.muted, appStyles.num, { fontSize: 15 }]}>
                <Text style={{ color: change >= 0 ? colors.accent : colors.text }}>
                  {mask(formatGain(change))} ({changePct >= 0 ? '+' : '−'}
                  {Math.abs(changePct).toFixed(1)}%)
                </Text>{' '}
                today{rate ? ` · ≈ ${mask(formatFiat(settings.fiat, value * rate))}` : ''}
              </Text>
              <Text style={[appStyles.muted, { color: colors.faint, fontSize: 12 }]}>
                Total in US dollars, the same as USDC
              </Text>
            </>
          )}
        </Appear>

        <Appear index={1} style={{ flexDirection: 'row', gap: 10, paddingVertical: 4 }}>
          <Action icon="download" label="Receive" onPress={() => router.push('/receive')} />
          <Action icon="maximize" label="Scan" hint="Scan to pay" onPress={() => router.push('/pay')} />
          {nfc ? <Action icon="radio" label="Tap" hint="Tap to pay" onPress={() => router.push({ pathname: '/pay', params: { mode: 'nfc' } })} /> : null}
          <Action icon="plus" label="Charge" onPress={() => router.push('/charge')} />
          <Action icon="bell" label="Alerts" onPress={() => router.push('/alerts')} />
        </Appear>

        <Appear index={2}>
          <Card style={{ gap: 4, paddingBottom: 8, paddingHorizontal: 0 }}>
            <View style={[appStyles.row, { paddingBottom: 4, paddingHorizontal: 20 }]}>
              <Text style={appStyles.heading}>Payments</Text>
              <PressableScale onPress={() => router.push('/ledger')} hitSlop={10}>
                <Text style={{ color: colors.accent, fontFamily: fonts.medium, fontSize: 14 }}>Ledger ›</Text>
              </PressableScale>
            </View>
            {ledger.data?.length ? (
              ledger.data.slice(0, 3).map((e, i) => <LedgerRow key={e.reference} entry={e} first={i === 0} />)
            ) : (
              <Text style={[appStyles.muted, { paddingBottom: 8, paddingHorizontal: 20 }]}>Charges and payments show up here, each with a receipt.</Text>
            )}
            <PressableScale onPress={() => router.push('/activity')} style={{ paddingHorizontal: 20, paddingVertical: 8 }}>
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 14 }}>All wallet transactions ›</Text>
            </PressableScale>
          </Card>
        </Appear>

        <Appear index={3}>
          <Card>
            <View style={appStyles.row}>
              <Text style={appStyles.heading}>Tokens</Text>
              {local ? (
                <Text style={[appStyles.muted, { color: colors.faint, fontSize: 12 }]}>
                  Buy {formatFiat(settings.fiat, local.buy)} · Sell {formatFiat(settings.fiat, local.sell)}
                </Text>
              ) : null}
            </View>
            {holdings.isError ? <Text style={appStyles.muted}>{formatError(holdings.error)}</Text> : null}
            {live && live.rows.length === 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={appStyles.muted}>Nothing here yet. Copy your address to receive crypto from another wallet.</Text>
                <PressableScale onPress={() => router.push('/receive')}>
                  <Text style={{ color: colors.accent, fontFamily: fonts.medium, fontSize: 15 }}>Receive crypto ›</Text>
                </PressableScale>
              </View>
            ) : null}
            {live?.rows.map((r) => <HoldingRow key={r.mint} row={r} hidden={hidden} />)}
          </Card>
        </Appear>
        <DataByCoinGecko />
      </ScrollView>

      <View style={{ bottom: pillsBottom, flexDirection: 'row', gap: 12, left: side, position: 'absolute', right: side }}>
        <Pill label="Charge" onPress={() => router.push('/charge')} background={colors.cardRaised} ink={colors.text} />
        <Pill label="Pay" onPress={() => router.push('/pay')} background={colors.brand} ink={colors.onBrand} />
      </View>
    </SafeAreaView>
  )
}

// One quick action: short label under the icon, full name for screen readers.
function Action({ icon, label, hint, onPress }: { icon: keyof typeof Feather.glyphMap; label: string; hint?: string; onPress: () => void }) {
  return (
    <View style={{ flex: 1 }}>
      <PressableScale feedback="selection" onPress={onPress} accessibilityRole="button" accessibilityLabel={hint ?? label} style={{ alignItems: 'center', gap: 10 }}>
        <View style={{ alignItems: 'center', aspectRatio: 1, backgroundColor: colors.card, borderColor: colors.border, borderRadius: 18, borderWidth: 1, justifyContent: 'center', maxWidth: 60, width: '100%' }}>
          <Feather name={icon} size={22} color={colors.text} />
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: colors.text, fontFamily: fonts.medium, fontSize: 13 }}>{label}</Text>
      </PressableScale>
    </View>
  )
}

function Pill({ label, onPress, background, ink }: { label: string; onPress: () => void; background: string; ink: string }) {
  return (
    // PressableScale styles its inner view, so the outer view takes the half of the row.
    <View style={{ flex: 1 }}>
      <PressableScale
        accessibilityRole="button"
        feedback="medium"
        onPress={onPress}
        style={{ alignItems: 'center', backgroundColor: background, borderColor: colors.border, borderRadius: radius.pill, borderWidth: 1, height: 56, justifyContent: 'center', width: '100%' }}
      >
        <Text style={{ color: ink, fontFamily: fonts.semibold, fontSize: 17 }}>{label}</Text>
      </PressableScale>
    </View>
  )
}
