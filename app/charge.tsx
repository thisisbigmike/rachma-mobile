import { Feather } from '@expo/vector-icons'
import { useMutation, useQuery } from '@tanstack/react-query'
import * as Notifications from 'expo-notifications'
import { Redirect, router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { Appear, haptic, PressableScale } from '@/components/motion'
import { Button, Card, DataByCoinGecko } from '@/components/ui'
import { appStyles, colors, fonts, MAX_WIDTH, radius } from '@/constants/app-styles'
import { startTapToPay } from '@/features/pay/hce'
import { recordEntry, removeEntry } from '@/features/pay/ledger'
import { usePaymentSignal } from '@/features/pay/live-signal'
import { nfcAvailable } from '@/features/pay/nfc'
import { forgetCharge, rememberCharge, settleCharge } from '@/features/pay/open-charges'
import { chargeStatus, createCharge, FIAT_SYMBOL, formatFiat, getRates, type Charge, type Fiat } from '@/features/pay/pay-api'
import { ensureWatching, setUpNotifications } from '@/features/live/watcher'
import { useSession } from '@/features/session/session-provider'
import { formatError } from '@/utils/format-error'
import { whileAway } from '@/features/lock/away'
import { useAppSettings } from '@/features/settings/settings-provider'

// The merchant's side: price a sale in local money, show it as a Solana Pay
// code and an NFC tag at once, then wait for the USDC and notify when it lands.
export default function ChargeScreen() {
  const { session } = useSession()
  const [fiat, setFiat] = useState<Fiat>(useAppSettings().settings.fiat)
  const [amount, setAmount] = useState('')
  // Long prices step down a size so they stay on one line on narrow phones.
  const priceSize = amount.length > 10 ? 28 : amount.length > 7 ? 34 : 44
  const [shop, setShop] = useState('')
  const [charge, setCharge] = useState<Charge | null>(null)
  const rates = useQuery({ queryKey: ['pay-rates'], queryFn: () => getRates(session!), enabled: !!session, staleTime: 60_000 })
  const create = useMutation({
    mutationFn: () => createCharge(session!, fiat, Number(amount.replace(/,/g, '')), shop || undefined),
    onSuccess: (c) => {
      setCharge(c)
      haptic('success')
      // Kept so the merchant hears about the payment even after leaving this screen.
      void rememberCharge(c, shop || undefined)
      void recordEntry(c.merchant, {
        reference: c.reference,
        side: 'received',
        status: 'waiting',
        fiat: c.fiat,
        fiatAmount: c.fiatAmount,
        priceText: null,
        usdc: c.usdc,
        label: shop || null,
        counterparty: null,
        paidWith: null,
        rate: c.rate,
        signature: null,
        createdAt: Date.now(),
        paidAt: null,
      })
      void whileAway(() => Notifications.requestPermissionsAsync())
        .then(setUpNotifications)
        .then(ensureWatching)
        .catch(() => undefined)
    },
  })

  if (!session) return <Redirect href="/" />
  const value = Number(amount.replace(/,/g, ''))
  const local = rates.data?.local[fiat]
  const rate = local?.sell
  const preview = rate && value > 0 ? `≈ ${(value / rate).toFixed(2)} USDC` : ' '

  return (
    <ScrollView style={appStyles.screen} contentContainerStyle={appStyles.content} keyboardShouldPersistTaps="handled">
      {charge ? (
        <ChargeCode charge={charge} onNew={() => {
          void forgetCharge(charge.reference)
          void removeEntry(charge.merchant, charge.reference)
          setCharge(null)
          setAmount('')
        }} />
      ) : (
        <>
          <Appear index={0}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(rates.data?.fiats ?? (['ngn', 'usd', 'kes', 'ghs'] as Fiat[])).map((f) => (
                <PressableScale
                  key={f}
                  feedback="selection"
                  onPress={() => setFiat(f)}
                  style={{
                    backgroundColor: f === fiat ? colors.text : 'transparent',
                    borderColor: f === fiat ? colors.text : colors.border,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  }}
                >
                  <Text style={{ color: f === fiat ? colors.background : colors.muted, fontFamily: fonts.medium, fontSize: 14 }}>{f.toUpperCase()}</Text>
                </PressableScale>
              ))}
            </ScrollView>
          </Appear>
          <Appear index={1}>
            <Card style={{ borderRadius: radius.panel, gap: 6 }}>
              <Text style={appStyles.label}>Price</Text>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
                <Text style={{ color: colors.faint, fontFamily: fonts.semibold, fontSize: priceSize }}>{FIAT_SYMBOL[fiat].trim()}</Text>
                <TextInput
                  value={amount}
                  onChangeText={(t) => setAmount(t.replace(/[^0-9.,]/g, ''))}
                  placeholder="0"
                  placeholderTextColor={colors.faint}
                  keyboardType="decimal-pad"
                  autoFocus
                  style={{ color: colors.text, flex: 1, fontFamily: fonts.semibold, fontSize: priceSize, padding: 0 }}
                  accessibilityLabel="Price in local money"
                />
              </View>
              <Text style={[appStyles.muted, appStyles.num]}>{preview}</Text>
            </Card>
          </Appear>
          <Appear index={2}>
            <TextInput
              value={shop}
              onChangeText={setShop}
              placeholder="Shop name (shown to the customer)"
              placeholderTextColor={colors.faint}
              maxLength={40}
              style={{
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: radius.control,
                borderWidth: 1,
                color: colors.text,
                fontFamily: fonts.regular,
                fontSize: 16,
                paddingHorizontal: 14,
                paddingVertical: 12,
              }}
            />
          </Appear>
          <Appear index={3}>
            <Button title="Show payment code" onPress={() => create.mutateAsync()} disabled={!(value > 0)} />
          </Appear>
          {rate ? (
            <Text style={[appStyles.muted, { color: colors.faint, textAlign: 'center' }]}>
              You get {formatFiat(fiat, rate)} for each USDC
            </Text>
          ) : null}
        </>
      )}
      <DataByCoinGecko />
    </ScrollView>
  )
}

function ChargeCode({ charge, onNew }: { charge: Charge; onNew: () => void }) {
  // The code fills the card on small phones: screen and card padding, then the code's own.
  const { width } = useWindowDimensions()
  const qrSize = Math.min(240, Math.min(width, MAX_WIDTH) - 32 - 44 - 32 - 2)
  const { session } = useSession()
  const [nfc, setNfc] = useState(false)
  const status = useQuery({
    queryKey: ['pay-status', charge.reference],
    queryFn: () => chargeStatus(session!, charge.reference),
    refetchInterval: (q) => (q.state.data?.paid ? false : 2000),
    refetchIntervalInBackground: true,
  })
  const paid = !!status.data?.paid
  // The chain tells us first; the server check then confirms it's to this merchant.
  const { refetch } = status
  usePaymentSignal(charge.reference, !paid, () => void refetch())

  const [tapped, setTapped] = useState(false)
  const [tapError, setTapError] = useState<string | null>(null)
  useEffect(() => {
    void nfcAvailable().then(setNfc)
  }, [])
  useEffect(() => {
    if (!paid) return
    haptic('success')
    void settleCharge(charge.merchant, charge.reference, status.data?.signature ?? null)
  }, [paid, charge.merchant, charge.reference, status.data?.signature])
  // While the code is up, this phone also acts as an NFC tag: another phone or
  // a POS terminal can tap it to read the charge.
  useEffect(() => {
    if (!nfc || paid) return
    let stop: (() => void) | null = null
    let live = true
    startTapToPay(charge.url, () => {
      haptic('success')
      setTapped(true)
    })
      .then((s) => (live ? (stop = s) : s()))
      .catch((e) => live && setTapError(formatError(e)))
    return () => {
      live = false
      stop?.()
    }
  }, [nfc, paid, charge.url])

  return (
    <>
      <Appear index={0}>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: paid ? colors.accent : colors.card,
            borderColor: paid ? colors.accent : colors.border,
            borderRadius: radius.panel,
            borderWidth: 1,
            gap: 14,
            padding: 22,
          }}
        >
          <Text style={[appStyles.label, paid ? { color: colors.onAccent } : null]}>{paid ? 'Paid' : 'Scan to pay'}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: paid ? colors.onAccent : colors.text, fontFamily: fonts.semibold, fontSize: 42, letterSpacing: -1 }}>
            {formatFiat(charge.fiat, charge.fiatAmount)}
          </Text>
          <Text style={[appStyles.num, { color: paid ? colors.onAccent : colors.muted, fontSize: 15 }]}>{charge.usdc} USDC</Text>
          {paid ? null : (
            <View style={{ backgroundColor: colors.text, borderRadius: radius.card, padding: 16 }}>
              <QRCode value={charge.url} size={qrSize} color={colors.background} backgroundColor={colors.text} />
            </View>
          )}
          {paid ? (
            <PressableScale onPress={() => void Linking.openURL(`https://solscan.io/tx/${status.data!.signature}`)}>
              <Text style={{ color: colors.onAccent, fontFamily: fonts.medium, fontSize: 15 }}>USDC received · View on Solscan ↗</Text>
            </PressableScale>
          ) : (
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
              <View style={{ borderColor: colors.accent, borderRadius: 4, borderWidth: 1.5, height: 8, width: 8 }} />
              <Text style={appStyles.muted}>Waiting for payment…</Text>
            </View>
          )}
        </View>
      </Appear>
      {/* No entrance animation here: this appears late (after the NFC check), and
          an animating block would land on top of the button under it. */}
      {!paid ? (
        <View style={{ backgroundColor: colors.card, borderColor: tapped ? colors.accent : colors.border, borderRadius: radius.card, borderWidth: 1, gap: 12, padding: 16 }}>
          <Text style={appStyles.label}>{tapped ? 'Customer’s phone connected' : 'The customer can pay by'}</Text>
          <Way icon="maximize" text="Scanning this code with their camera" />
          {nfc && !tapError ? <Way icon="radio" text="Tapping their phone or card reader to the back of this phone" active={tapped} /> : null}
          {tapError ? <Text style={appStyles.muted}>NFC tap isn’t available on this phone, so customers scan the code.</Text> : null}
        </View>
      ) : null}
      {paid ? <Button title="View receipt" variant="secondary" onPress={() => router.push({ pathname: '/receipt', params: { ref: charge.reference } })} /> : null}
      <Button title={paid ? 'New charge' : 'Cancel and start over'} variant={paid ? 'primary' : 'secondary'} onPress={onNew} />
      <Text style={[appStyles.muted, { color: colors.faint, textAlign: 'center' }]}>
        Priced at {formatFiat(charge.fiat, charge.rate)} per USDC. Any Solana Pay wallet can pay it too.
      </Text>
    </>
  )
}

function Way({ icon, text, active = false }: { icon: keyof typeof Feather.glyphMap; text: string; active?: boolean }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
      <View style={{ alignItems: 'center', backgroundColor: active ? colors.accent : colors.cardRaised, borderRadius: 18, height: 36, justifyContent: 'center', width: 36 }}>
        <Feather name={icon} size={18} color={active ? colors.onAccent : colors.text} />
      </View>
      <Text style={[appStyles.text, { flex: 1, fontSize: 15 }]}>{text}</Text>
    </View>
  )
}
