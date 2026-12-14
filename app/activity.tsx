import { useLocalSearchParams } from 'expo-router'
import { memo, useMemo, useState } from 'react'
import { Linking, SectionList, Text, View } from 'react-native'
import { Appear, PressableScale } from '@/components/motion'
import { DataByCoinGecko, Segmented, TokenAvatar } from '@/components/ui'
import { appStyles, colors } from '@/constants/app-styles'
import type { History, HistoryEvent, Leg } from '@/features/history/history-types'
import { useHistory } from '@/features/history/use-history'
import { yearBounds } from '@/features/pnl/pnl-engine'
import { symbolOf } from '@/features/pnl/pnl-export'
import { formatAmount, formatUsd } from '@/utils/format-usd'

const KIND = { trade: 'Swap', received: 'Received', sent: 'Sent' }
const PRICE_NOTE = { market: '', pool: 'pool price', implied: 'from the swap' }
type Filter = 'all' | 'swaps' | 'transfers'

export default function ActivityScreen() {
  const params = useLocalSearchParams<{ year?: string }>()
  const year = Number(params.year) || new Date().getUTCFullYear()
  const { data } = useHistory()
  const [filter, setFilter] = useState<Filter>('all')

  // The year's transactions, newest first, grouped by month.
  const sections = useMemo(() => {
    const [start, end] = yearBounds(year)
    const events = (data?.events ?? [])
      .filter((e) => e.timestamp >= start && e.timestamp < end)
      .filter((e) => filter === 'all' || (filter === 'swaps') === (e.kind === 'trade'))
      .sort((a, b) => b.timestamp - a.timestamp)
    const byMonth = new Map<string, HistoryEvent[]>()
    for (const e of events) {
      const month = new Date(e.timestamp * 1000).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
      byMonth.set(month, [...(byMonth.get(month) ?? []), e])
    }
    return [...byMonth].map(([title, items]) => ({ title, data: items }))
  }, [data, year, filter])
  const count = sections.reduce((n, s) => n + s.data.length, 0)

  if (!data) return null
  return (
    <SectionList
      style={appStyles.screen}
      contentContainerStyle={[appStyles.content, { gap: 0 }]}
      sections={sections}
      keyExtractor={(e) => e.signature}
      stickySectionHeadersEnabled
      initialNumToRender={14}
      windowSize={9}
      ListHeaderComponent={
        <View style={[appStyles.stack, { marginBottom: 8 }]}>
          <Segmented<Filter>
            options={[
              { value: 'all', label: `All ${year}` },
              { value: 'swaps', label: 'Swaps' },
              { value: 'transfers', label: 'Transfers' },
            ]}
            value={filter}
            onChange={setFilter}
          />
          <Text style={[appStyles.muted, { color: colors.faint }]}>
            {count} transaction{count === 1 ? '' : 's'} · tap one to open it on Solscan
          </Text>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View style={{ backgroundColor: colors.background, paddingBottom: 8, paddingTop: 14 }}>
          <Text style={appStyles.label}>{section.title}</Text>
        </View>
      )}
      renderItem={({ item, index }) => <EventRow event={item} history={data} index={index} />}
      ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      ListEmptyComponent={
        <Text style={[appStyles.muted, { marginTop: 24, textAlign: 'center' }]}>Nothing here for {year}.</Text>
      }
      ListFooterComponent={
        <View style={{ marginTop: 20 }}>
          <DataByCoinGecko />
        </View>
      }
    />
  )
}

const EventRow = memo(function EventRow({
  event,
  history,
  index,
}: {
  event: HistoryEvent
  history: History
  index: number
}) {
  const outs = event.legs.filter((l) => l.amount < 0)
  const ins = event.legs.filter((l) => l.amount > 0)
  const lead = ins[0] ?? outs[0]
  const value = event.legs.reduce((max, l) => Math.max(max, l.usd ?? 0), 0)
  const unpriced = event.legs.some((l) => l.usd === null)
  const note = event.legs.map((l) => (l.priceFrom ? PRICE_NOTE[l.priceFrom] : '')).find(Boolean)

  return (
    <Appear index={index < 10 ? index : 0}>
      <PressableScale
        accessibilityRole="link"
        feedback="selection"
        scaleTo={0.98}
        onPress={() => void Linking.openURL(`https://solscan.io/tx/${event.signature}`)}
        style={[appStyles.card, { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 }]}
      >
        <TokenAvatar image={history.tokens[lead.mint]?.image} symbol={symbolOf(history, lead.mint)} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={appStyles.row}>
            <Text style={appStyles.heading}>{KIND[event.kind]}</Text>
            <Text style={[appStyles.num, { color: unpriced ? colors.muted : colors.text }]}>
              {unpriced && value === 0 ? 'no price' : formatUsd(value)}
            </Text>
          </View>
          <Text style={[appStyles.muted, appStyles.num]} numberOfLines={1}>
            {[...outs, ...ins]
              .map((l) => legText(l, symbolOf(history, l.mint)))
              .join(event.kind === 'trade' ? '  →  ' : ' · ')}
          </Text>
          <Text style={[appStyles.muted, { color: colors.faint, fontSize: 12 }]}>
            {new Date(event.timestamp * 1000).toLocaleString('en-US', {
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              month: 'short',
              timeZone: 'UTC',
            })}{' '}
            UTC{note ? ` · ${note}` : ''}
          </Text>
        </View>
      </PressableScale>
    </Appear>
  )
})

function legText(leg: Leg, symbol: string) {
  return `${leg.amount > 0 ? '+' : '−'}${formatAmount(Math.abs(leg.amount))} ${symbol}`
}
