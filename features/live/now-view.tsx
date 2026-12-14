import { useEffect, useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import { Appear, CountUp, haptic, PressableScale, Skeleton } from '@/components/motion'
import { Pill } from '@/components/pnl-ui'
import { Button, Card, Segmented, TokenAvatar } from '@/components/ui'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import type { History } from '@/features/history/history-types'
import { whatMoved, withUnrealized, type LiveRow } from '@/features/live/live-engine'
import { useHoldings } from '@/features/live/use-holdings'
import { loadSettings, setAlerts, type WatchSettings } from '@/features/live/watcher'
import { summarize } from '@/features/pnl/pnl-engine'
import { updateWidget } from '@/features/widget/update-widget'
import { snapshotOf } from '@/features/widget/widget-snapshot'
import { formatError } from '@/utils/format-error'
import { formatAmount, formatGain, formatUsd } from '@/utils/format-usd'

// What the wallet holds right now: its value, today's change, unrealized profit
// and loss from the history's cost basis, and what moved each token.
export function NowView({ history }: { history: History | undefined }) {
  const holdings = useHoldings()
  const positions = useMemo(
    () => (history ? summarize(history.events, new Date().getUTCFullYear()).positions : []),
    [history],
  )
  const live = useMemo(
    () => (holdings.data ? withUnrealized(holdings.data.holdings, positions) : null),
    [holdings.data, positions],
  )
  const snapshot = useMemo(() => (live ? snapshotOf(live) : null), [live])

  useEffect(() => {
    if (snapshot) void updateWidget(snapshot)
  }, [snapshot])

  if (holdings.isPending) {
    return (
      <Card style={{ gap: 14 }}>
        <Skeleton width={110} height={12} />
        <Skeleton width={190} height={40} radius={radius.control} />
        <Skeleton width={150} height={14} />
      </Card>
    )
  }
  if (holdings.isError) {
    return (
      <Card>
        <Text style={appStyles.heading}>We couldn’t load your holdings</Text>
        <Text style={appStyles.muted}>{formatError(holdings.error)}</Text>
        <Button title="Try again" onPress={() => holdings.refetch()} />
      </Card>
    )
  }

  const up = (snapshot?.change24h ?? 0) >= 0
  return (
    <>
      <Appear index={0}>
        <Card style={{ backgroundColor: colors.card, borderRadius: radius.panel, gap: 10 }}>
          <Text style={appStyles.label}>Holdings now</Text>
          <CountUp
            value={live!.value}
            format={formatUsd}
            style={[
              appStyles.num,
              { color: colors.text, fontFamily: fonts.semibold, fontSize: 42, letterSpacing: -1 },
            ]}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill value={snapshot!.change24h} suffix=" today" />
            {live!.covered ? <Pill value={live!.unrealized} suffix=" unrealized" /> : null}
          </View>
          <Text style={[appStyles.muted, { color: colors.faint }]}>
            Prices from CoinGecko, refreshed every minute. Unrealized is value now minus what you paid, first in, first
            out.
          </Text>
        </Card>
      </Appear>

      <Appear index={1}>
        <AlertsCard />
      </Appear>

      <Appear index={2}>
        <Card>
          <Text style={appStyles.label}>What you hold</Text>
          {live!.rows.length === 0 ? (
            <Text style={appStyles.muted}>
              This wallet holds nothing worth more than a cent right now. Buy or receive a token and it shows up here.
            </Text>
          ) : null}
          {live!.rows.map((r) => (
            <HoldingRow key={r.mint} row={r} />
          ))}
        </Card>
      </Appear>
    </>
  )
}

export function HoldingRow({ row, hidden = false }: { row: LiveRow; hidden?: boolean }) {
  const [open, setOpen] = useState(false)
  const lines = whatMoved(row)
  return (
    <PressableScale feedback="selection" scaleTo={0.98} onPress={() => setOpen((o) => !o)}>
      <View style={{ gap: 8 }}>
        <View style={appStyles.row}>
          <View style={{ alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 12 }}>
            <TokenAvatar image={row.image} symbol={row.symbol} size={38} />
            <View style={{ flexShrink: 1 }}>
              <Text style={appStyles.heading} numberOfLines={1}>
                {row.symbol}
              </Text>
              <Text style={[appStyles.muted, { color: colors.faint }]} numberOfLines={1}>
                {hidden ? '•••• · ••••' : `${formatAmount(row.amount)} · ${formatUsd(row.valueUsd)}`}
              </Text>
            </View>
          </View>
          {row.change24h === null ? null : <Pill value={row.change24h} percent />}
        </View>
        {open ? (
          <View style={{ backgroundColor: colors.cardRaised, borderRadius: radius.control, gap: 4, padding: 12 }}>
            <Text style={appStyles.label}>What moved it</Text>
            {lines.length ? (
              lines.map((l) => (
                <Text key={l} style={appStyles.muted}>
                  {l[0].toUpperCase() + l.slice(1)}
                </Text>
              ))
            ) : (
              <Text style={appStyles.muted}>A quiet day: no big change in price, volume or trading.</Text>
            )}
            <Text style={[appStyles.muted, { color: colors.faint }]}>
              {row.unrealized === null
                ? 'Cost unknown: some of these tokens came from before your history.'
                : `Paid ${formatUsd(row.cost)} · ${formatGain(row.unrealized)} unrealized`}
            </Text>
          </View>
        ) : null}
      </View>
    </PressableScale>
  )
}

export function AlertsCard() {
  // Starts from the defaults and never renders empty: a card that mounts late
  // lands under the next card while its entrance animation is still running.
  const [settings, setSettings] = useState<WatchSettings>({ alerts: false, thresholdPct: 10 })
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    void loadSettings().then(setSettings)
  }, [])

  async function save(next: WatchSettings) {
    const ok = await setAlerts(next)
    setDenied(!ok)
    if (ok) {
      setSettings(next)
      haptic('success')
    }
  }

  return (
    <Card>
      <View style={appStyles.row}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Text style={appStyles.heading}>Move alerts</Text>
          <Text style={appStyles.muted}>
            {settings.alerts
              ? `A notification when a holding moves ${settings.thresholdPct}% in a day, with what moved it. After each buy we ask why.`
              : 'Get told when a holding moves a lot, and why. After each buy we ask why you bought.'}
          </Text>
        </View>
      </View>
      {settings.alerts ? (
        <Segmented
          options={[5, 10, 20].map((n) => ({ value: n, label: `${n}%` }))}
          value={settings.thresholdPct}
          onChange={(n) => void save({ ...settings, thresholdPct: n })}
        />
      ) : null}
      <Button
        title={settings.alerts ? 'Turn alerts off' : 'Turn on alerts'}
        variant={settings.alerts ? 'secondary' : 'primary'}
        onPress={() => save({ ...settings, alerts: !settings.alerts })}
      />
      {denied ? (
        <Text style={[appStyles.muted, appStyles.textDanger]}>
          Notifications are off for this app. Turn them on in Android settings, then try again.
        </Text>
      ) : null}
    </Card>
  )
}
