import { useMutation, useQuery } from '@tanstack/react-query'
import { Feather } from '@expo/vector-icons'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Linking, ScrollView, Text, View } from 'react-native'
import { Appear, haptic, PressableScale, Skeleton } from '@/components/motion'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Card, DataByCoinGecko, Segmented, TokenAvatar } from '@/components/ui'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import { recordEntry } from '@/features/pay/ledger'
import { cancelNfc, nfcAvailable, readTag } from '@/features/pay/nfc'
import { buildPayment, payOptions, type PayOption } from '@/features/pay/pay-api'
import { parsePayRequest, type PayRequest } from '@/features/pay/solana-pay'
import { useSession } from '@/features/session/session-provider'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { whileAway } from '@/features/lock/away'
import { formatAmount, formatUsd } from '@/utils/format-usd'

// The customer's side: scan a merchant's code (or tap their NFC tag), pick any
// token you hold, and sign one transaction that pays the exact USDC.
export default function PayScreen() {
  const { session } = useSession()
  const [request, setRequest] = useState<PayRequest | null>(null)
  if (!session) return <Redirect href="/" />
  return (
    <ScrollView style={appStyles.screen} contentContainerStyle={appStyles.content}>
      {request ? <Choose request={request} onBack={() => setRequest(null)} /> : <Scan onRequest={setRequest} />}
      <DataByCoinGecko />
    </ScrollView>
  )
}

type Mode = 'camera' | 'nfc'

// Two ways in: the camera for a payment code, or NFC for a merchant's tag. The
// NFC choice only shows on phones that have NFC, and turns the camera off.
function Scan({ onRequest }: { onRequest: (r: PayRequest) => void }) {
  const [nfc, setNfc] = useState(false)
  // Home's Tap to Pay opens this screen with NFC already chosen.
  const wanted = useLocalSearchParams<{ mode?: string }>().mode === 'nfc' ? 'nfc' : 'camera'
  const [mode, setMode] = useState<Mode>('camera')
  const [error, setError] = useState<string | null>(null)
  const handled = useRef(false)

  useEffect(() => {
    void nfcAvailable().then((ok) => {
      setNfc(ok)
      if (ok && wanted === 'nfc') setMode('nfc')
    })
  }, [wanted])

  // Stable, so the NFC listener isn't restarted on every render.
  const accept = useCallback(
    (text: string) => {
      if (handled.current) return
      const parsed = parsePayRequest(text)
      if ('error' in parsed) {
        setError(parsed.error)
        return
      }
      handled.current = true
      haptic('success')
      onRequest(parsed)
    },
    [onRequest],
  )

  return (
    <>
      {nfc ? (
        <Segmented
          options={[
            { value: 'camera' as Mode, label: 'Camera' },
            { value: 'nfc' as Mode, label: 'NFC tag' },
          ]}
          value={mode}
          onChange={(m) => {
            setError(null)
            setMode(m)
          }}
        />
      ) : null}
      {mode === 'camera' ? <CameraScan onText={accept} /> : <NfcScan onText={accept} onError={setError} />}
      {error ? <Text style={[appStyles.muted, appStyles.textDanger, { textAlign: 'center' }]}>{error}</Text> : null}
    </>
  )
}

// No entrance animation on the scanner: the Camera/NFC switch above it
// appears late, and an animating block would land on top of it.
function CameraScan({ onText }: { onText: (text: string) => void }) {
  const [permission, requestPermission] = useCameraPermissions()
  return (
    <>
      <View>
        <View style={{ aspectRatio: 1, backgroundColor: colors.card, borderRadius: radius.panel, overflow: 'hidden' }}>
          {permission?.granted ? (
            <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => onText(data)} />
          ) : (
            <View style={{ alignItems: 'center', flex: 1, gap: 14, justifyContent: 'center', padding: 24 }}>
              <Feather name="camera" size={40} color={colors.muted} />
              <Text style={[appStyles.heading, { textAlign: 'center' }]}>Scan the merchant’s payment code</Text>
              <Button title="Turn on the camera" onPress={() => whileAway(() => requestPermission())} />
            </View>
          )}
        </View>
      </View>
      <Text style={[appStyles.muted, { textAlign: 'center' }]}>Point the camera at the merchant’s code.</Text>
    </>
  )
}

// Listens for a tag as soon as it's shown, and stops when the user switches away.
function NfcScan({ onText, onError }: { onText: (text: string) => void; onError: (message: string) => void }) {
  const [attempt, setAttempt] = useState(0)
  const [waiting, setWaiting] = useState(true)

  useEffect(() => {
    let live = true
    setWaiting(true)
    readTag()
      .then((text) => live && onText(text))
      .catch((e) => {
        if (!live) return
        setWaiting(false)
        onError(formatError(e))
      })
    return () => {
      live = false
      void cancelNfc()
    }
  }, [attempt, onText, onError])

  return (
    <View>
      <View style={{ alignItems: 'center', aspectRatio: 1, backgroundColor: colors.card, borderColor: colors.border, borderRadius: radius.panel, borderWidth: 1, gap: 18, justifyContent: 'center', padding: 24 }}>
        <View style={{ alignItems: 'center', backgroundColor: colors.brand, borderRadius: 60, height: 120, justifyContent: 'center', width: 120 }}>
          <Feather name="radio" size={52} color={colors.onBrand} />
        </View>
        <Text style={[appStyles.heading, { fontSize: 20, textAlign: 'center' }]}>{waiting ? 'Hold your phone to the tag' : 'No tag read'}</Text>
        <Text style={[appStyles.muted, { textAlign: 'center' }]}>
          {waiting ? 'Touch the back of the phone to the merchant’s NFC tag and keep it there for a second.' : 'Try again, holding the phone still on the tag.'}
        </Text>
        {waiting ? null : <Button title="Try again" variant="secondary" onPress={() => setAttempt((a) => a + 1)} />}
      </View>
    </View>
  )
}

function Choose({ request, onBack }: { request: PayRequest; onBack: () => void }) {
  const { session } = useSession()
  const { sendSerialized } = useSeekerWallet()
  const [picked, setPicked] = useState<string | null>(null)
  const options = useQuery({
    queryKey: ['pay-options', request.usdcRaw],
    queryFn: () => payOptions(session!, request.usdcRaw),
    staleTime: 15_000,
  })
  const pay = useMutation({
    mutationFn: async (mint: string) => {
      const { transaction } = await buildPayment(session!, {
        merchant: request.merchant,
        reference: request.reference,
        usdcRaw: request.usdcRaw,
        inputMint: mint,
      })
      return sendSerialized(transaction)
    },
    onSuccess: (signature, mint) => {
      haptic('success')
      void recordPayment(session!.address, request, list.find((o) => o.mint === mint), signature)
    },
    onError: () => haptic('error'),
  })
  const list = options.data?.options ?? []
  const choice = list.find((o) => o.mint === picked) ?? list[0]

  if (pay.data) {
    return (
      <Appear>
        <View style={{ backgroundColor: colors.accent, borderRadius: radius.panel, gap: 10, padding: 24 }}>
          <Text style={[appStyles.label, { color: colors.onAccent }]}>Paid</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: colors.onAccent, fontFamily: fonts.semibold, fontSize: 40, letterSpacing: -1 }}>{request.message ?? `${request.usdc} USDC`}</Text>
          <Text style={{ color: colors.onAccent, fontFamily: fonts.regular, fontSize: 15 }}>
            {request.label ?? 'The merchant'} received {request.usdc} USDC.
          </Text>
          <PressableScale onPress={() => void Linking.openURL(`https://solscan.io/tx/${pay.data}`)}>
            <Text style={{ color: colors.onAccent, fontFamily: fonts.medium, fontSize: 15 }}>View on Solscan ↗</Text>
          </PressableScale>
        </View>
        <Button title="View receipt" variant="secondary" onPress={() => router.push({ pathname: '/receipt', params: { ref: request.reference } })} />
      </Appear>
    )
  }

  return (
    <>
      <Appear index={0}>
        <Card style={{ borderRadius: radius.panel, gap: 6 }}>
          <Text style={appStyles.label}>{request.label ?? 'Payment'}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: 40, letterSpacing: -1 }}>{request.message ?? `${request.usdc} USDC`}</Text>
          <Text style={[appStyles.muted, appStyles.num]}>
            {request.usdc} USDC to {ellipsify(request.merchant, 4)}
          </Text>
        </Card>
      </Appear>

      <Appear index={1}>
        <Card>
          <Text style={appStyles.label}>Pay with</Text>
          {options.isPending ? (
            <>
              <Skeleton width="100%" height={56} radius={radius.card} />
              <Skeleton width="100%" height={56} radius={radius.card} />
            </>
          ) : null}
          {options.isError ? <Text style={[appStyles.muted, appStyles.textDanger]}>{formatError(options.error)}</Text> : null}
          {options.isSuccess && list.length === 0 ? (
            <Text style={appStyles.muted}>None of your tokens covers {request.usdc} USDC right now.</Text>
          ) : null}
          {list.map((o) => (
            <OptionRow key={o.mint} option={o} selected={o.mint === choice?.mint} onPress={() => setPicked(o.mint)} />
          ))}
          <Text style={[appStyles.muted, { color: colors.faint }]}>
            Quotes from Jupiter for exactly {request.usdc} USDC. Prices and pool depth from CoinGecko.
          </Text>
        </Card>
      </Appear>

      {choice ? (
        <Appear index={2}>
          <Button title={`Pay ${formatAmount(choice.amount)} ${choice.symbol}`} onPress={() => pay.mutateAsync(choice.mint)} />
        </Appear>
      ) : null}
      <Button title="Scan another code" variant="secondary" onPress={onBack} />
    </>
  )
}

function OptionRow({ option: o, selected, onPress }: { option: PayOption; selected: boolean; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      feedback="selection"
      scaleTo={0.98}
      onPress={onPress}
      style={{
        borderColor: selected ? colors.accent : colors.border,
        borderRadius: radius.card,
        borderWidth: selected ? 2 : 1,
        gap: 8,
        padding: 14,
      }}
    >
      <View style={appStyles.row}>
        <View style={{ alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 12 }}>
          <TokenAvatar image={o.image} symbol={o.symbol} size={36} />
          <View style={{ flexShrink: 1 }}>
            <Text style={appStyles.heading} numberOfLines={1}>
              {formatAmount(o.amount)} {o.symbol}
            </Text>
            <Text style={[appStyles.muted, { color: colors.faint }]} numberOfLines={1}>
              You hold {o.valueUsd === null ? '?' : formatUsd(o.valueUsd)}
              {o.liquidityUsd === null ? '' : ` · pools ${formatUsd(o.liquidityUsd)}`}
            </Text>
          </View>
        </View>
        <View
          style={{
            backgroundColor: o.warning ? colors.brand : colors.accent,
            borderRadius: radius.pill,
            paddingHorizontal: 10,
            paddingVertical: 4,
          }}
        >
          <Text style={{ color: o.warning ? colors.onBrand : colors.onAccent, fontFamily: fonts.medium, fontSize: 12 }}>
            {o.warning ? 'Check' : o.priceImpactPct < 0.5 ? 'Deep market' : `${o.priceImpactPct.toFixed(1)}% impact`}
          </Text>
        </View>
      </View>
      {o.warning ? <Text style={appStyles.muted}>{o.warning}</Text> : null}
    </PressableScale>
  )
}

// The customer's own record of what they paid, for the ledger and the receipt.
function recordPayment(wallet: string, request: PayRequest, used: PayOption | undefined, signature: string) {
  const now = Date.now()
  return recordEntry(wallet, {
    reference: request.reference,
    side: 'paid',
    status: 'paid',
    fiat: null,
    fiatAmount: null,
    priceText: request.message,
    usdc: request.usdc,
    label: request.label,
    counterparty: request.merchant,
    paidWith: used ? { symbol: used.symbol, amount: used.amount } : null,
    rate: null,
    signature,
    createdAt: now,
    paidAt: now,
  })
}
