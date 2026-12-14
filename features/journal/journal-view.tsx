import { useMutation } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import { Appear, haptic, PressableScale } from '@/components/motion'
import { Pill } from '@/components/pnl-ui'
import { Button, Card, TokenAvatar } from '@/components/ui'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import type { History } from '@/features/history/history-types'
import { useJournal } from '@/features/journal/journal-provider'
import { buysIn } from '@/features/journal/journal-store'
import { pnlByReason, REASONS, summarize, winRate, type Reason, type YearSummary } from '@/features/pnl/pnl-engine'
import { symbolOf } from '@/features/pnl/pnl-export'
import { api, useSession } from '@/features/session/session-provider'
import { formatAmount, formatUsd } from '@/utils/format-usd'

const BUYS_SHOWN = 15

// The trade journal: why each buy was made, which reasons made money, and AI
// notes on those habits written through Rachma.
export function JournalView({ history, year }: { history: History; year: number }) {
  const { journal, tag } = useJournal()
  const summary = useMemo(() => summarize(history.events, year), [history.events, year])
  const reasons = useMemo(() => pnlByReason(summary.sales, journal), [summary.sales, journal])
  const buys = useMemo(() => buysIn(history.events).slice(0, BUYS_SHOWN), [history.events])
  const untagged = buys.filter((b) => !journal[b.signature]).length
  const peak = Math.max(1, ...reasons.map((r) => Math.abs(r.pnl)))

  return (
    <>
      <Appear index={0}>
        <AiNotes history={history} summary={summary} year={year} reasons={reasons} />
      </Appear>

      <Appear index={1}>
        <Card>
          <Text style={appStyles.label}>{`What your reasons made · ${year}`}</Text>
          {reasons.length === 0 ? (
            <Text style={appStyles.muted}>No sales with a known result in {year} yet. Tag your buys below, and once you sell, this shows which reasons make you money.</Text>
          ) : null}
          {reasons.map((r) => (
            <View key={r.reason} style={{ gap: 6 }}>
              <View style={appStyles.row}>
                <Text style={appStyles.heading}>{r.reason}</Text>
                <Pill value={r.pnl} />
              </View>
              <View style={{ backgroundColor: colors.cardRaised, borderRadius: radius.pill, height: 6, overflow: 'hidden' }}>
                <View
                  style={{
                    backgroundColor: r.pnl >= 0 ? colors.accent : colors.brandHover,
                    borderRadius: radius.pill,
                    height: 6,
                    width: `${Math.max(4, (Math.abs(r.pnl) / peak) * 100)}%`,
                  }}
                />
              </View>
              <Text style={[appStyles.muted, { color: colors.faint }]}>
                {r.sales} sale{r.sales === 1 ? '' : 's'} · {r.wins} won
              </Text>
            </View>
          ))}
        </Card>
      </Appear>

      <Appear index={2}>
        <Card>
          <View style={appStyles.row}>
            <Text style={appStyles.label}>Why did you buy?</Text>
            {untagged ? <Text style={[appStyles.muted, { color: colors.faint }]}>{untagged} to tag</Text> : null}
          </View>
          {buys.length === 0 ? (
            <Text style={appStyles.muted}>No buys yet. Swap SOL or a stablecoin for a token and it shows up here.</Text>
          ) : null}
          {buys.map((b) => {
            const symbol = symbolOf(history, b.mint)
            const picked = journal[b.signature]?.reason
            return (
              <View key={b.signature} style={{ gap: 10 }}>
                <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
                  <TokenAvatar image={history.tokens[b.mint]?.image} symbol={symbol} size={34} />
                  <View style={{ flexShrink: 1 }}>
                    <Text style={appStyles.heading} numberOfLines={1}>
                      {formatAmount(b.amount)} {symbol}
                    </Text>
                    <Text style={[appStyles.muted, { color: colors.faint }]}>
                      {new Date(b.timestamp * 1000).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                      {b.usd === null ? '' : ` · ${formatUsd(b.usd)}`}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {REASONS.map((r) => (
                    <ReasonChip key={r} reason={r} selected={picked === r} onPress={() => void tag(b.signature, r)} />
                  ))}
                </View>
              </View>
            )
          })}
        </Card>
      </Appear>
    </>
  )
}

function ReasonChip({ reason, selected, onPress }: { reason: Reason; selected: boolean; onPress: () => void }) {
  return (
    <PressableScale
      feedback="selection"
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        if (!selected) onPress()
      }}
      style={{
        backgroundColor: selected ? colors.accent : 'transparent',
        borderColor: selected ? colors.accent : colors.border,
        borderRadius: radius.pill,
        borderWidth: 1,
        paddingHorizontal: 12,
        paddingVertical: 6,
      }}
    >
      <Text style={{ color: selected ? colors.onAccent : colors.muted, fontFamily: fonts.medium, fontSize: 13 }}>{reason}</Text>
    </PressableScale>
  )
}

type Insights = {
  text: string
  model: string
  provider: string
  priceUsd: number
  receiptId: string
  verified: boolean
  paymentTx: string | null
}

// Sends this year's totals (no wallet address, no transactions) to the API,
// which asks a model through Rachma and checks the provider's signed receipt.
function AiNotes({
  history,
  summary,
  year,
  reasons,
}: {
  history: History
  summary: YearSummary
  year: number
  reasons: ReturnType<typeof pnlByReason>
}) {
  const { session } = useSession()
  const [shownFor, setShownFor] = useState<number | null>(null)
  const notes = useMutation({
    mutationFn: () => {
      const rate = winRate(summary.sales)
      return api<Insights>('/insights', {
        method: 'POST',
        headers: { authorization: `Bearer ${session!.token}` },
        body: JSON.stringify({
          year,
          net: summary.net,
          winRate: rate,
          sales: summary.sales.length,
          byReason: reasons.map((r) => ({ reason: r.reason, pnl: r.pnl, sales: r.sales, wins: r.wins })),
          tokens: summary.byToken
            .slice(0, 10)
            .map((t) => ({ symbol: symbolOf(history, t.mint).slice(0, 20), pnl: t.pnl, sales: t.sales })),
        }),
      })
    },
    onSuccess: () => {
      setShownFor(year)
      haptic('success')
    },
  })
  const data = shownFor === year ? notes.data : undefined
  const lines = data?.text
    .split('\n')
    .map((l) => l.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean)

  return (
    <Card style={{ borderRadius: radius.panel }}>
      <View style={[appStyles.row, { flexWrap: 'wrap' }]}>
        <Text style={[appStyles.label, { flexShrink: 1 }]}>AI notes on your habits</Text>
        <Text style={[appStyles.muted, { color: colors.faint }]}>via Rachma</Text>
      </View>
      {lines ? (
        <View style={{ gap: 10 }}>
          {lines.map((l) => (
            <View key={l} style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ backgroundColor: colors.accent, borderRadius: 3, height: 6, marginTop: 8, width: 6 }} />
              <Text style={[appStyles.text, { flex: 1, lineHeight: 22 }]}>{l}</Text>
            </View>
          ))}
          <View
            style={{
              alignSelf: 'flex-start',
              backgroundColor: data!.verified ? colors.accent : colors.brand,
              borderRadius: radius.pill,
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <Text style={{ color: data!.verified ? colors.onAccent : colors.onBrand, fontFamily: fonts.medium, fontSize: 12 }}>
              {data!.verified ? 'Receipt signed by the provider' : 'Receipt didn’t check out'}
            </Text>
          </View>
          <Text style={[appStyles.muted, { color: colors.faint }]}>
            Written by {data!.model} on {data!.provider} · ${data!.priceUsd.toFixed(3)}
            {data!.paymentTx ? ' paid in USDC' : ''} · not financial advice
          </Text>
        </View>
      ) : (
        <Text style={appStyles.muted}>
          A model reads your {year} totals and your reasons for buying, and tells you which habits make or lose you money.
          Only the totals are sent, never your wallet or transactions.
        </Text>
      )}
      <Button
        title={lines ? 'Write new notes' : 'Get AI notes'}
        variant={lines ? 'secondary' : 'primary'}
        onPress={() => notes.mutateAsync()}
      />
    </Card>
  )
}
