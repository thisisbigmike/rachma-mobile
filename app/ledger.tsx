import { useQuery } from '@tanstack/react-query'
import { File, Paths } from 'expo-file-system'
import { Redirect, router, useFocusEffect } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { useCallback, useMemo, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Appear, PressableScale } from '@/components/motion'
import { Button, Card, Segmented } from '@/components/ui'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import { ledgerCsv, loadLedger, startOfToday, totals, type LedgerEntry, type LedgerTotals } from '@/features/pay/ledger'
import { LedgerRow } from '@/features/pay/ledger-row'
import { formatFiat, type Fiat } from '@/features/pay/pay-api'
import { whileAway } from '@/features/lock/away'
import { useSession } from '@/features/session/session-provider'

type Filter = 'all' | 'received' | 'paid'

// Every Rachma payment on this wallet: charges paid to you and codes you paid,
// with today's takings on top. Each row opens its receipt.
export default function LedgerScreen() {
  const { session } = useSession()
  const [filter, setFilter] = useState<Filter>('all')
  const ledger = useQuery({
    queryKey: ['ledger', session?.address],
    queryFn: () => loadLedger(session!.address),
    enabled: !!session,
  })
  // Payments land while other screens are open; recount on coming back.
  const { refetch } = ledger
  useFocusEffect(
    useCallback(() => {
      void refetch()
    }, [refetch]),
  )

  const list = useMemo(() => ledger.data ?? [], [ledger.data])
  const days = useMemo(() => {
    const byDay = new Map<string, LedgerEntry[]>()
    for (const e of list) {
      if (filter !== 'all' && e.side !== filter) continue
      const day = new Date(e.paidAt ?? e.createdAt).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })
      byDay.set(day, [...(byDay.get(day) ?? []), e])
    }
    return [...byDay]
  }, [list, filter])

  if (!session) return <Redirect href="/" />
  const today = totals(list, 'received', startOfToday())
  const allIn = totals(list, 'received')
  const allOut = totals(list, 'paid')

  async function exportCsv() {
    const file = new File(Paths.cache, `rachma-ledger-${new Date().toISOString().slice(0, 10)}.csv`)
    file.write(ledgerCsv(list))
    await whileAway(() => Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export ledger' }))
  }

  return (
    <ScrollView style={appStyles.screen} contentContainerStyle={appStyles.content}>
      <Appear index={0}>
        <View style={{ backgroundColor: colors.accent, borderRadius: radius.panel, gap: 6, padding: 22 }}>
          <Text style={[appStyles.label, { color: colors.onAccent }]}>Received today</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: colors.onAccent, fontFamily: fonts.semibold, fontSize: 40, letterSpacing: -1 }}>
            {headline(today)}
          </Text>
          <Text style={[appStyles.num, { color: colors.onAccent, fontSize: 15 }]}>
            {Object.keys(today.fiat).length ? `${today.usdc.toFixed(2)} USDC · ` : ''}
            {today.count} {today.count === 1 ? 'sale' : 'sales'}
          </Text>
        </View>
      </Appear>

      <Appear index={1} style={{ flexDirection: 'row', gap: 12 }}>
        <Tile label="All received" value={`${allIn.usdc.toFixed(2)} USDC`} note={`${allIn.count} paid`} />
        <Tile label="All paid out" value={`${allOut.usdc.toFixed(2)} USDC`} note={`${allOut.count} payments`} />
      </Appear>

      <Segmented<Filter>
        options={[
          { value: 'all', label: 'All' },
          { value: 'received', label: 'Received' },
          { value: 'paid', label: 'Paid' },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {ledger.isSuccess && days.length === 0 ? (
        <Card>
          <Text style={appStyles.heading}>Nothing here yet</Text>
          <Text style={appStyles.muted}>Charges you make and codes you pay show up here, each with a receipt.</Text>
        </Card>
      ) : null}

      {days.map(([day, entries]) => (
        <View key={day} style={{ gap: 8 }}>
          <Text style={[appStyles.label, { paddingHorizontal: 4 }]}>{day}</Text>
          <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' }}>
            {entries.map((e, i) => (
              <LedgerRow key={e.reference} entry={e} first={i === 0} />
            ))}
          </View>
        </View>
      ))}

      {list.length ? <Button title="Export ledger (CSV)" variant="secondary" onPress={exportCsv} /> : null}
      <PressableScale onPress={() => router.push('/activity')} style={{ alignItems: 'center', paddingVertical: 8 }}>
        <Text style={{ color: colors.accent, fontFamily: fonts.medium, fontSize: 15 }}>All wallet transactions ›</Text>
      </PressableScale>
    </ScrollView>
  )
}

// The local money taken most leads; with none, the USDC.
function headline(t: LedgerTotals): string {
  const [fiat, amount] = (Object.entries(t.fiat) as [Fiat, number][]).sort((a, b) => b[1] - a[1])[0] ?? []
  return fiat ? formatFiat(fiat, amount!) : `${t.usdc.toFixed(2)} USDC`
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, flex: 1, gap: 4, padding: 14 }}>
      <Text style={appStyles.label}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[appStyles.num, { color: colors.text, fontFamily: fonts.semibold, fontSize: 18 }]}>{value}</Text>
      <Text style={[appStyles.muted, { color: colors.faint, fontSize: 13 }]}>{note}</Text>
    </View>
  )
}
