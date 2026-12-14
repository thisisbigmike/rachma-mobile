import { File, Paths } from 'expo-file-system'
import * as Print from 'expo-print'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { useEffect, useMemo, useState } from 'react'
import { Linking, RefreshControl, ScrollView, Text, View } from 'react-native'
import { Appear, CountUp, GrowBar, haptic, PressableScale, Skeleton } from '@/components/motion'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Pill, Stat } from '@/components/pnl-ui'
import { Button, Card, DataByCoinGecko, Segmented, TokenAvatar } from '@/components/ui'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import { BRAND } from '@/constants/brand'
import type { History } from '@/features/history/history-types'
import { useHistory } from '@/features/history/use-history'
import { JournalView } from '@/features/journal/journal-view'
import { NowView } from '@/features/live/now-view'
import { monthlyPnl, summarize, winRate, yearsIn, type YearSummary } from '@/features/pnl/pnl-engine'
import { symbolOf, toCsv, toHtml } from '@/features/pnl/pnl-export'
import { recordInstruction, sha256Hex } from '@/features/record/record-report'
import { useSession } from '@/features/session/session-provider'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { formatGain, formatUsd } from '@/utils/format-usd'

const THIS_YEAR = new Date().getUTCFullYear()
const FILE_PREFIX = BRAND.name.toLowerCase()
const MONTHS = 'JFMAMJJASOND'.split('')

type Tab = 'now' | 'year' | 'journal'
const TABS: { value: Tab; label: string }[] = [
  { value: 'now', label: 'Now' },
  { value: 'year', label: 'Year' },
  { value: 'journal', label: 'Journal' },
]
const isTab = (x: unknown): x is Tab => x === 'now' || x === 'year' || x === 'journal'

export default function ReportScreen() {
  const { session, signOut } = useSession()
  const { sendTransactions } = useSeekerWallet()
  const history = useHistory()
  // A notification can open a tab directly ("why did you buy?" opens the journal).
  const params = useLocalSearchParams<{ screen?: string }>()
  const [tab, setTab] = useState<Tab>(isTab(params.screen) ? params.screen : 'now')
  useEffect(() => {
    if (isTab(params.screen)) setTab(params.screen)
  }, [params.screen])
  const years = useMemo(() => {
    const found = yearsIn(history.data?.events ?? [])
    return found.includes(THIS_YEAR) ? found : [THIS_YEAR, ...found]
  }, [history.data])
  const [year, setYear] = useState(THIS_YEAR)
  const [record, setRecord] = useState<{ year: number; hash: string; signature: string } | null>(null)
  const summary = useMemo(() => (history.data ? summarize(history.data.events, year) : null), [history.data, year])

  useEffect(() => {
    if (history.isSuccess) haptic('success')
  }, [history.isSuccess])

  if (!session) return <Redirect href="/" />

  async function share(name: string, contents: string, mimeType: string) {
    const file = new File(Paths.cache, name)
    file.write(contents)
    await Sharing.shareAsync(file.uri, { mimeType })
  }

  async function exportPdf() {
    const csv = toCsv(history.data!, year)
    const hash = record?.year === year && record.hash === sha256Hex(csv) ? record.hash : undefined
    const { uri } = await Print.printToFileAsync({ html: toHtml(history.data!, year, hash) })
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' })
  }

  async function recordOnSolana() {
    const hash = sha256Hex(toCsv(history.data!, year))
    try {
      const signature = await sendTransactions([recordInstruction(year, hash)])
      setRecord({ hash, signature, year })
      haptic('success')
    } catch (e) {
      const message = formatError(e)
      throw new Error(
        /insufficient|0x1\b|no record of a prior credit/i.test(message)
          ? 'Your wallet needs a little SOL for the network fee (about 0.000005 SOL).'
          : message,
      )
    }
  }

  return (
    <ScrollView
      style={appStyles.screen}
      contentContainerStyle={appStyles.content}
      refreshControl={
        <RefreshControl
          refreshing={history.isRefetching}
          onRefresh={() => {
            haptic('light')
            void history.refetch()
          }}
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor={colors.card}
        />
      }
    >
      <View style={appStyles.row}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
          <View style={{ backgroundColor: colors.accent, borderRadius: 4, height: 8, width: 8 }} />
          <Text style={[appStyles.muted, appStyles.num]}>{ellipsify(session.address, 5)}</Text>
        </View>
        <PressableScale feedback="selection" onPress={() => void signOut()} hitSlop={10}>
          <Text style={[appStyles.muted, { color: colors.accent, fontFamily: fonts.semibold }]}>Sign out</Text>
        </PressableScale>
      </View>

      <Segmented options={TABS} value={tab} onChange={setTab} />

      {tab === 'now' ? <NowView history={history.data} /> : null}

      {tab !== 'now' ? (
        <Segmented options={years.map((y) => ({ value: y, label: String(y) }))} value={year} onChange={setYear} />
      ) : null}

      {tab === 'now' ? null : history.isPending ? (
        <Loading />
      ) : history.isError ? (
        <Appear>
          <Card>
            <Text style={appStyles.heading}>We couldn’t load your history</Text>
            <Text style={appStyles.muted}>{formatError(history.error)}</Text>
            <Button title="Try again" onPress={() => history.refetch()} />
          </Card>
        </Appear>
      ) : summary && tab === 'journal' ? (
        <JournalView key={year} history={history.data!} year={year} />
      ) : summary ? (
        <Report key={year} history={history.data!} summary={summary} year={year} />
      ) : null}

      {summary && tab === 'year' ? (
        <Appear index={5}>
          <Card>
            <Text style={appStyles.label}>Export and record</Text>
            <ActionRow
              title="Share CSV"
              detail="Every swap and transfer, priced"
              onPress={() => share(`${FILE_PREFIX}-${year}.csv`, toCsv(history.data!, year), 'text/csv')}
            />
            <ActionRow title="Share PDF report" detail="Totals, tokens and every sale" onPress={exportPdf} />
            <Button title={`Record the ${year} report on Solana`} onPress={recordOnSolana} />
            <Text style={appStyles.muted}>
              Saves a SHA-256 fingerprint of the {year} CSV in a memo signed by your wallet, so you can show later that
              these records existed in this form. Costs about 0.000005 SOL.
            </Text>
            {record ? (
              <PressableScale onPress={() => void Linking.openURL(`https://solscan.io/tx/${record.signature}`)}>
                <View style={{ borderColor: colors.accent, borderRadius: radius.control, borderWidth: 1, padding: 12 }}>
                  <Text style={[appStyles.muted, appStyles.textSuccess]}>
                    Recorded the {record.year} report · {record.hash.slice(0, 10)}… · View on Solscan ↗
                  </Text>
                </View>
              </PressableScale>
            ) : null}
          </Card>
        </Appear>
      ) : null}

      <DataByCoinGecko />
    </ScrollView>
  )
}

function Report({ history, summary, year }: { history: History; summary: YearSummary; year: number }) {
  const months = useMemo(() => monthlyPnl(summary.sales), [summary.sales])
  const rate = winRate(summary.sales)
  const peak = Math.max(1, ...months.map(Math.abs))
  const up = summary.net >= 0
  // Crimson Depth puts colour in one solid block: sand for a gain, crimson for a loss.
  const ink = up ? colors.onAccent : colors.onBrand
  const dim = up ? 'rgba(22, 22, 22, 0.55)' : 'rgba(242, 241, 237, 0.6)'

  return (
    <>
      <Appear index={0}>
        <Card
          style={{
            backgroundColor: up ? colors.accent : colors.brand,
            borderColor: 'transparent',
            borderRadius: radius.panel,
            gap: 14,
          }}
        >
          <Text style={[appStyles.label, { color: dim }]}>{`Realized P&L · ${year}`}</Text>
          <CountUp
            value={summary.net}
            format={formatGain}
            style={[
              appStyles.num,
              {
                color: ink,
                fontSize: 44,
                fontFamily: fonts.semibold,
                letterSpacing: -1,
              },
            ]}
          />
          <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: 6, height: 64 }}>
            {months.map((m, i) => (
              <View key={i} style={{ alignItems: 'center', flex: 1, gap: 4, justifyContent: 'flex-end' }}>
                <View style={{ height: 48, justifyContent: 'flex-end', width: '100%' }}>
                  {m === 0 ? (
                    <View style={{ backgroundColor: dim, borderRadius: 2, height: 2 }} />
                  ) : (
                    <GrowBar
                      index={i}
                      height={Math.max(4, (Math.abs(m) / peak) * 48)}
                      color={m > 0 ? ink : dim}
                    />
                  )}
                </View>
                <Text style={{ color: dim, fontFamily: fonts.mono, fontSize: 10 }}>{MONTHS[i]}</Text>
              </View>
            ))}
          </View>
        </Card>
      </Appear>

      <Appear index={1} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Stat label="Profit" value={formatUsd(summary.profit)} tone="good" />
        <Stat label="Loss" value={formatUsd(summary.loss)} tone={summary.loss < 0 ? 'bad' : undefined} />
        <Stat label="Sold for" value={formatUsd(summary.proceeds)} />
        <Stat
          label="Win rate"
          value={rate === null ? '—' : `${Math.round(rate * 100)}%`}
          detail={`${summary.sales.length} sales`}
        />
      </Appear>

      <Missing summary={summary} history={history} />

      <Appear index={3}>
        <Card>
          <View style={appStyles.row}>
            <Text style={appStyles.label}>By token</Text>
            <Text style={[appStyles.muted, { color: colors.faint }]}>Cost: first in, first out</Text>
          </View>
          {summary.byToken.length === 0 ? (
            <Text style={appStyles.muted}>No sales with a known result in {year} yet.</Text>
          ) : null}
          {summary.byToken.slice(0, 10).map((t) => {
            const symbol = symbolOf(history, t.mint)
            return (
              <View key={t.mint} style={appStyles.row}>
                <View style={{ alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 12 }}>
                  <TokenAvatar image={history.tokens[t.mint]?.image} symbol={symbol} size={36} />
                  <View style={{ flexShrink: 1 }}>
                    <Text style={appStyles.heading} numberOfLines={1}>
                      {symbol}
                    </Text>
                    <Text style={[appStyles.muted, appStyles.num]}>
                      {t.sales} sale{t.sales === 1 ? '' : 's'} · sold for {formatUsd(t.proceeds)}
                    </Text>
                  </View>
                </View>
                <Pill value={t.pnl} />
              </View>
            )
          })}
          <Button
            title="See every transaction"
            variant="secondary"
            onPress={() => router.push({ pathname: '/activity', params: { year } })}
          />
        </Card>
      </Appear>
    </>
  )
}



function ActionRow({ title, detail, onPress }: { title: string; detail: string; onPress: () => Promise<unknown> }) {
  const [error, setError] = useState<string | null>(null)
  return (
    <View>
      <PressableScale
        accessibilityRole="button"
        onPress={() => {
          setError(null)
          onPress().catch((e) => {
            haptic('error')
            setError(formatError(e))
          })
        }}
        style={[appStyles.row, { backgroundColor: colors.cardRaised, borderRadius: radius.card, padding: 14 }]}
      >
        <View style={{ flexShrink: 1 }}>
          <Text style={appStyles.heading}>{title}</Text>
          <Text style={appStyles.muted}>{detail}</Text>
        </View>
        <Text style={{ color: colors.faint, fontSize: 22 }}>›</Text>
      </PressableScale>
      {error ? <Text style={[appStyles.muted, appStyles.textDanger, { marginTop: 6 }]}>{error}</Text> : null}
    </View>
  )
}

function Missing({ summary, history }: { summary: YearSummary; history: History }) {
  const notes = [
    summary.incomplete
      ? `${summary.incomplete} sale${summary.incomplete === 1 ? ' is' : 's are'} left out of the totals: no price, or the tokens arrived before this wallet’s history starts.`
      : null,
    summary.unpriced
      ? `${summary.unpriced} balance change${summary.unpriced === 1 ? ' has' : 's have'} no USD price from CoinGecko.`
      : null,
    history.truncated
      ? 'This wallet has more history than one report reads (2,000 transactions), so the oldest activity is missing.'
      : null,
    history.skippedMints.length
      ? `${history.skippedMints.length} rarely used token${history.skippedMints.length === 1 ? ' was' : 's were'} not priced.`
      : null,
  ].filter(Boolean)
  if (!notes.length) return null
  return (
    <Appear index={2}>
      <Card>
        <Text style={appStyles.label}>What’s missing</Text>
        {notes.map((n) => (
          <Text key={n} style={appStyles.muted}>
            {n}
          </Text>
        ))}
      </Card>
    </Appear>
  )
}

const STEPS = ['Reading your transactions', 'Pricing every trade with CoinGecko', 'Working out profit and loss']

function Loading() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 4000)
    return () => clearInterval(id)
  }, [])
  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 14 }}>
        <Skeleton width={120} height={12} />
        <Skeleton width={200} height={40} radius={12} />
        <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: 6, height: 48 }}>
          {MONTHS.map((_, i) => (
            <Skeleton key={i} width={`${100 / 12 - 1}%`} height={10 + ((i * 7) % 30)} radius={4} />
          ))}
        </View>
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1 }}>
          <Skeleton width={60} height={10} />
          <Skeleton width={90} height={20} />
        </Card>
        <Card style={{ flex: 1 }}>
          <Skeleton width={60} height={10} />
          <Skeleton width={90} height={20} />
        </Card>
      </View>
      <Appear key={step}>
        <Text style={[appStyles.muted, { textAlign: 'center' }]}>
          {STEPS[step]}… A busy wallet can take up to a minute.
        </Text>
      </Appear>
    </View>
  )
}
