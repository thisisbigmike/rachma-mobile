import { Feather } from '@expo/vector-icons'
import { useQuery } from '@tanstack/react-query'
import * as Print from 'expo-print'
import { Redirect, useLocalSearchParams } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { Linking, ScrollView, Text, View } from 'react-native'
import { Appear, PressableScale } from '@/components/motion'
import { Button, Card, Line } from '@/components/ui'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import { BRAND } from '@/constants/brand'
import { findEntry, isExpired, priceOf, type LedgerEntry } from '@/features/pay/ledger'
import { chargeStatus, formatFiat } from '@/features/pay/pay-api'
import { useSession } from '@/features/session/session-provider'
import { ellipsify } from '@/utils/ellipsify'
import { whileAway } from '@/features/lock/away'
import { formatAmount } from '@/utils/format-usd'

// One payment's receipt: what it was for, the local price and the USDC, who
// paid whom, and the Solana transaction that settled it, checked on the chain.

const when = (ms: number) =>
  new Date(ms).toLocaleString('en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

export default function ReceiptScreen() {
  const { session } = useSession()
  const ref = useLocalSearchParams<{ ref?: string }>().ref ?? ''
  const entry = useQuery({
    queryKey: ['ledger-entry', session?.address, ref],
    queryFn: () => findEntry(session!.address, ref),
    enabled: !!session && !!ref,
  })
  // The chain is the evidence: the receipt checks the payment is there.
  const onChain = useQuery({
    queryKey: ['pay-status', ref],
    queryFn: () => chargeStatus(session!, ref),
    enabled: !!session && !!ref && entry.data?.status === 'paid',
    staleTime: 60_000,
  })

  if (!session) return <Redirect href="/" />
  const e = entry.data
  if (entry.isPending) return <View style={appStyles.screen} />
  if (!e) {
    return (
      <View style={[appStyles.screen, appStyles.content]}>
        <Text style={appStyles.muted}>No receipt for this payment on this phone.</Text>
      </View>
    )
  }

  const signature = onChain.data?.signature ?? e.signature
  const received = e.side === 'received'
  const expired = isExpired(e)
  const state = e.status === 'paid' ? (onChain.data?.paid ? 'Confirmed on Solana' : onChain.isPending ? 'Checking Solana…' : 'Paid') : expired ? 'Expired, not paid' : 'Waiting for payment'

  return (
    <ScrollView style={appStyles.screen} contentContainerStyle={appStyles.content}>
      <Appear index={0}>
        <View style={{ alignItems: 'center', backgroundColor: e.status === 'paid' ? colors.accent : colors.card, borderColor: colors.border, borderRadius: radius.panel, borderWidth: e.status === 'paid' ? 0 : 1, gap: 8, padding: 24 }}>
          <Text style={[appStyles.label, e.status === 'paid' ? { color: colors.onAccent } : null]}>{received ? 'Payment received' : 'Payment sent'}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: e.status === 'paid' ? colors.onAccent : colors.text, fontFamily: fonts.semibold, fontSize: 40, letterSpacing: -1 }}>
            {priceOf(e)}
          </Text>
          <Text style={[appStyles.num, { color: e.status === 'paid' ? colors.onAccent : colors.muted, fontSize: 15 }]}>{e.usdc} USDC</Text>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
            <Feather name={onChain.data?.paid ? 'check-circle' : e.status === 'paid' ? 'check' : 'clock'} size={15} color={e.status === 'paid' ? colors.onAccent : colors.muted} />
            <Text style={{ color: e.status === 'paid' ? colors.onAccent : colors.muted, fontFamily: fonts.medium, fontSize: 14 }}>{state}</Text>
          </View>
        </View>
      </Appear>

      <Appear index={1}>
        <Card>
          {e.label ? <Line label="Shop" value={e.label} /> : null}
          <Line label="Date" value={when(e.paidAt ?? e.createdAt)} />
          <Line label="Price" value={priceOf(e)} />
          <Line label="Settled in" value={`${e.usdc} USDC`} />
          {e.rate && e.fiat ? <Line label="Rate" value={`${formatFiat(e.fiat, e.rate)} per USDC`} /> : null}
          {e.paidWith ? <Line label="Paid with" value={`${formatAmount(e.paidWith.amount)} ${e.paidWith.symbol}`} /> : null}
          <Line label={received ? 'To (you)' : 'To'} value={ellipsify(received ? session.address : (e.counterparty ?? ''), 5)} />
          {!received ? <Line label="From (you)" value={ellipsify(session.address, 5)} /> : null}
          <Line label="Reference" value={ellipsify(e.reference, 5)} />
          {signature ? <Line label="Transaction" value={ellipsify(signature, 6)} /> : null}
        </Card>
      </Appear>

      {e.status === 'paid' ? (
        <Appear index={2} style={{ gap: 12 }}>
          <Button title="Share receipt" onPress={() => shareReceipt(e, session.address, signature)} />
          {signature ? (
            <PressableScale onPress={() => void Linking.openURL(`https://solscan.io/tx/${signature}`)} style={{ alignItems: 'center', paddingVertical: 8 }}>
              <Text style={{ color: colors.accent, fontFamily: fonts.medium, fontSize: 15 }}>View on Solscan ↗</Text>
            </PressableScale>
          ) : null}
        </Appear>
      ) : null}
      <Text style={[appStyles.muted, { color: colors.faint, textAlign: 'center' }]}>
        The USDC moved on Solana; this receipt adds what it was for. {BRAND.name} never holds the money.
      </Text>
    </ScrollView>
  )
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// A one-page PDF of the receipt, shared through the phone's share sheet.
async function shareReceipt(e: LedgerEntry, wallet: string, signature: string | null) {
  const received = e.side === 'received'
  const rows: [string, string][] = [
    ...(e.label ? [['Shop', e.label] as [string, string]] : []),
    ['Date', when(e.paidAt ?? e.createdAt)],
    ['Price', priceOf(e)],
    ['Settled in', `${e.usdc} USDC`],
    ...(e.rate && e.fiat ? [['Rate', `${formatFiat(e.fiat, e.rate)} per USDC`] as [string, string]] : []),
    ...(e.paidWith ? [['Paid with', `${formatAmount(e.paidWith.amount)} ${e.paidWith.symbol}`] as [string, string]] : []),
    ['To', received ? wallet : (e.counterparty ?? '')],
    ...(!received ? [['From', wallet] as [string, string]] : []),
    ['Reference', e.reference],
    ...(signature ? [['Transaction', signature] as [string, string]] : []),
  ]
  const html = `<!doctype html><html><head><meta charset="utf-8" /><style>
    body { font-family: -apple-system, Roboto, sans-serif; color: #161616; margin: 40px; }
    .brand { color: #710014; font-weight: 600; letter-spacing: 0.08em; font-size: 12px; }
    h1 { font-size: 40px; margin: 18px 0 4px; letter-spacing: -1px; }
    .usdc { color: #5c5a56; font-size: 16px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    td { padding: 10px 0; border-bottom: 1px solid #e4e2dc; vertical-align: top; }
    td:first-child { color: #5c5a56; width: 30%; }
    td:last-child { word-break: break-all; }
    .foot { margin-top: 28px; color: #8f8b84; font-size: 11px; }
  </style></head><body>
    <div class="brand">${esc(BRAND.name.toUpperCase())} · ${received ? 'PAYMENT RECEIVED' : 'PAYMENT SENT'}</div>
    <h1>${esc(priceOf(e))}</h1>
    <div class="usdc">${esc(e.usdc)} USDC on Solana</div>
    <table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
    <div class="foot">${signature ? `Check it on Solana: solscan.io/tx/${esc(signature)}. ` : ''}Prices by CoinGecko API.</div>
  </body></html>`
  const { uri } = await Print.printToFileAsync({ html })
  await whileAway(() => Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Share receipt' }))
}
