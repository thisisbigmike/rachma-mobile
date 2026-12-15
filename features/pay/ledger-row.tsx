import { Feather } from '@expo/vector-icons'
import { router } from 'expo-router'
import { Text, View } from 'react-native'
import { PressableScale } from '@/components/motion'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import { isExpired, priceOf, type LedgerEntry } from '@/features/pay/ledger'
import { ellipsify } from '@/utils/ellipsify'

// One payment in a list: what it was for, when, the price and its state. Opens the receipt.
export function LedgerRow({ entry: e, first }: { entry: LedgerEntry; first: boolean }) {
  const received = e.side === 'received'
  const expired = isExpired(e)
  const pill = e.status === 'paid' ? (received ? 'Received' : 'Paid') : expired ? 'Expired' : 'Waiting'
  return (
    <PressableScale
      feedback="selection"
      scaleTo={0.99}
      accessibilityRole="button"
      accessibilityLabel={`${pill} ${priceOf(e)}, open receipt`}
      onPress={() => router.push({ pathname: '/receipt', params: { ref: e.reference } })}
      style={{ alignItems: 'center', borderColor: colors.border, borderTopWidth: first ? 0 : 1, flexDirection: 'row', gap: 12, padding: 14 }}
    >
      <View style={{ alignItems: 'center', backgroundColor: colors.cardRaised, borderRadius: 18, height: 36, justifyContent: 'center', width: 36 }}>
        <Feather name={received ? 'arrow-down-left' : 'arrow-up-right'} size={18} color={e.status === 'paid' ? colors.accent : colors.muted} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={appStyles.heading} numberOfLines={1}>
          {e.label ?? (received ? 'Charge' : `To ${ellipsify(e.counterparty ?? '', 4)}`)}
        </Text>
        <Text style={[appStyles.muted, { color: colors.faint, fontSize: 13 }]} numberOfLines={1}>
          {new Date(e.paidAt ?? e.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · {e.usdc} USDC
          {e.paidWith ? ` · paid in ${e.paidWith.symbol}` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={[appStyles.num, { color: colors.text, fontFamily: fonts.semibold, fontSize: 15 }]}>
          {e.status !== 'paid' ? '' : received ? '+' : '−'}
          {priceOf(e)}
        </Text>
        <View style={{ backgroundColor: e.status === 'paid' ? colors.accent : expired ? colors.brand : colors.cardRaised, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
          <Text style={{ color: e.status === 'paid' ? colors.onAccent : expired ? colors.onBrand : colors.muted, fontFamily: fonts.medium, fontSize: 11 }}>{pill}</Text>
        </View>
      </View>
    </PressableScale>
  )
}
