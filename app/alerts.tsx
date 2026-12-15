import { Feather } from '@expo/vector-icons'
import { useQuery } from '@tanstack/react-query'
import * as Notifications from 'expo-notifications'
import { Redirect } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, Text, TextInput, View } from 'react-native'
import { Appear, haptic, PressableScale } from '@/components/motion'
import { Card, DataByCoinGecko, TokenAvatar } from '@/components/ui'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import { ensureWatching, setUpNotifications } from '@/features/live/watcher'
import { api, useSession } from '@/features/session/session-provider'
import { loadWatchlist, saveWatchlist, type Reading, type Rule, type WatchItem } from '@/features/watch/watch-store'
import { updateAlertsWidget } from '@/features/widget/update-widget'
import { formatError } from '@/utils/format-error'
import { whileAway } from '@/features/lock/away'
import { formatUsd } from '@/utils/format-usd'

type Found = { mint: string; symbol: string; name: string; image: string | null; priceUsd: number | null; liquidityUsd: number | null }

const price = (n: number | null) => (n === null ? '—' : n >= 1 ? formatUsd(n) : `$${n.toPrecision(3)}`)

const FIELDS: { rule: Rule; label: string; unit: '$' | '%' }[] = [
  { rule: 'priceAbove', label: 'Price goes above', unit: '$' },
  { rule: 'priceBelow', label: 'Price falls below', unit: '$' },
  { rule: 'liquidityBelow', label: 'Liquidity drops below', unit: '$' },
  { rule: 'holderAbove', label: 'One wallet holds more than', unit: '%' },
]

// Price alerts on any Solana token CoinGecko covers: search, set your lines,
// and the background watcher notifies you when one is crossed.
export default function AlertsScreen() {
  const { session } = useSession()
  const [items, setItems] = useState<WatchItem[]>([])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    void loadWatchlist().then(setItems)
  }, [])

  const auth = { authorization: `Bearer ${session?.token}` }
  const search = useQuery({
    queryKey: ['watch-search', query.trim()],
    queryFn: () => api<{ tokens: Found[] }>(`/watch/search?q=${encodeURIComponent(query.trim())}`, { headers: auth }),
    enabled: !!session && query.trim().length >= 2,
    staleTime: 60_000,
  })
  const mints = items.map((i) => i.mint).join(',')
  const holders = items.filter((i) => i.holderAbove !== undefined).map((i) => i.mint).join(',')
  const readings = useQuery({
    queryKey: ['watch-read', mints, holders],
    queryFn: () => api<{ readings: Reading[] }>(`/watch/read?mints=${mints}&holders=${holders}`, { headers: auth }),
    enabled: !!session && items.length > 0,
    refetchInterval: 60_000,
  })
  const byMint = new Map((readings.data?.readings ?? []).map((r) => [r.mint, r]))
  // The alerts widget follows what this screen shows.
  useEffect(() => {
    void updateAlertsWidget(items, readings.data?.readings ?? [])
  }, [items, readings.data])

  if (!session) return <Redirect href="/" />

  async function save(next: WatchItem[]) {
    setItems(next)
    await saveWatchlist(next)
  }

  async function add(t: Found) {
    if (items.some((i) => i.mint === t.mint)) return setOpen(t.mint)
    haptic('success')
    await save([{ mint: t.mint, symbol: t.symbol, image: t.image, priceAbove: t.priceUsd ? Number((t.priceUsd * 1.2).toPrecision(3)) : undefined, priceBelow: t.priceUsd ? Number((t.priceUsd * 0.8).toPrecision(3)) : undefined }, ...items])
    setQuery('')
    setOpen(t.mint)
    // Alerts need notifications on, and the watcher running.
    await whileAway(() => Notifications.requestPermissionsAsync()).catch(() => undefined)
    await setUpNotifications().catch(() => undefined)
    await ensureWatching().catch(() => undefined)
  }

  return (
    <ScrollView style={appStyles.screen} contentContainerStyle={appStyles.content} keyboardShouldPersistTaps="handled">
      <Appear index={0}>
        <View style={{ alignItems: 'center', backgroundColor: colors.card, borderColor: colors.border, borderRadius: radius.pill, borderWidth: 1, flexDirection: 'row', gap: 10, paddingHorizontal: 16 }}>
          <Feather name="search" size={18} color={colors.faint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search any token or paste its address"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
            style={{ color: colors.text, flex: 1, fontFamily: fonts.regular, fontSize: 16, paddingVertical: 14 }}
          />
        </View>
      </Appear>

      {query.trim().length >= 2 ? (
        <Card>
          {search.isPending ? <Text style={appStyles.muted}>Searching…</Text> : null}
          {search.isError ? <Text style={appStyles.muted}>{formatError(search.error)}</Text> : null}
          {search.data && search.data.tokens.length === 0 ? <Text style={appStyles.muted}>No Solana token by that name.</Text> : null}
          {search.data?.tokens.map((t) => (
            <PressableScale key={t.mint} feedback="selection" onPress={() => void add(t)} style={appStyles.row}>
              <View style={{ alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 12 }}>
                <TokenAvatar image={t.image} symbol={t.symbol} size={36} />
                <View style={{ flexShrink: 1 }}>
                  <Text style={appStyles.heading} numberOfLines={1}>{t.symbol}</Text>
                  <Text style={[appStyles.muted, { color: colors.faint }]} numberOfLines={1}>
                    {price(t.priceUsd)} · pools {t.liquidityUsd === null ? '—' : formatUsd(t.liquidityUsd)}
                  </Text>
                </View>
              </View>
              <Feather name="plus-circle" size={22} color={colors.accent} />
            </PressableScale>
          ))}
        </Card>
      ) : null}

      {items.length === 0 && query.trim().length < 2 ? (
        <Card>
          <Text style={appStyles.heading}>No alerts yet</Text>
          <Text style={appStyles.muted}>
            Search any token CoinGecko covers and get told when its price crosses a line, its liquidity drops, or one wallet starts holding too much.
          </Text>
        </Card>
      ) : null}

      {items.map((item, i) => {
        const r = byMint.get(item.mint)
        const expanded = open === item.mint
        return (
          <Appear key={item.mint} index={i + 1}>
            <Card>
              <PressableScale feedback="selection" onPress={() => setOpen(expanded ? null : item.mint)} style={appStyles.row}>
                <View style={{ alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 12 }}>
                  <TokenAvatar image={item.image} symbol={item.symbol} size={38} />
                  <View style={{ flexShrink: 1 }}>
                    <Text style={appStyles.heading} numberOfLines={1}>{item.symbol}</Text>
                    <Text style={[appStyles.muted, { color: colors.faint }]} numberOfLines={1}>
                      {r ? `${price(r.priceUsd)} · pools ${r.liquidityUsd === null ? '—' : formatUsd(r.liquidityUsd)}` : 'Loading…'}
                      {r?.topHolderPct != null ? ` · top wallet ${r.topHolderPct.toFixed(1)}%` : ''}
                    </Text>
                  </View>
                </View>
                <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.faint} />
              </PressableScale>
              {expanded ? (
                <View style={{ gap: 10 }}>
                  {FIELDS.map((f) => (
                    <Line
                      key={f.rule}
                      label={f.label}
                      unit={f.unit}
                      value={item[f.rule]}
                      onChange={(v) => void save(items.map((x) => (x.mint === item.mint ? { ...x, [f.rule]: v, fired: { ...x.fired, [f.rule]: 0 } } : x)))}
                    />
                  ))}
                  <PressableScale feedback="medium" onPress={() => void save(items.filter((x) => x.mint !== item.mint))} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
                    <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 14 }}>Remove alert</Text>
                  </PressableScale>
                </View>
              ) : null}
            </Card>
          </Appear>
        )
      })}
      {items.length ? (
        <Text style={[appStyles.muted, { color: colors.faint, textAlign: 'center' }]}>
          Checked about every 15 minutes, even with the app closed. Each line notifies at most every six hours.
        </Text>
      ) : null}
      <DataByCoinGecko />
    </ScrollView>
  )
}

// One alert line: empty means off.
function Line({ label, unit, value, onChange }: { label: string; unit: '$' | '%'; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value))
  return (
    <View style={[appStyles.row, { backgroundColor: colors.cardRaised, borderRadius: radius.control, paddingHorizontal: 14, paddingVertical: 4 }]}>
      <Text style={[appStyles.text, { flexShrink: 1, fontSize: 14 }]}>{label}</Text>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
        {unit === '$' ? <Text style={appStyles.muted}>$</Text> : null}
        <TextInput
          value={text}
          onChangeText={(t) => setText(t.replace(/[^0-9.]/g, ''))}
          onEndEditing={() => {
            const n = Number(text)
            onChange(text && Number.isFinite(n) && n > 0 ? n : undefined)
          }}
          placeholder="off"
          placeholderTextColor={colors.faint}
          keyboardType="decimal-pad"
          style={{ color: colors.text, fontFamily: fonts.medium, fontSize: 15, minWidth: 80, paddingVertical: 10, textAlign: 'right' }}
        />
        {unit === '%' ? <Text style={appStyles.muted}>%</Text> : null}
      </View>
    </View>
  )
}
