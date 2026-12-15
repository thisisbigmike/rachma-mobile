'use no memo'
// The widget library calls these as plain functions, outside React, so the
// React Compiler must leave them alone.

import { FlexWidget, TextWidget } from 'react-native-android-widget'
import { BRAND } from '@/constants/brand'
import type { WidgetSnapshot } from '@/features/widget/widget-snapshot'
import { formatGain, formatUsd } from '@/utils/format-usd'

// The home-screen widget: holdings value, today's change and the biggest movers,
// in Rachma's Crimson Depth colours. Tapping it opens the app.

const OBSIDIAN = '#161616'
const PEARL = '#f2f1ed'
const SAND = '#b38f6f'
const MUTED = '#a8a49d'

export function PnlWidget({ snapshot }: { snapshot: WidgetSnapshot | null }) {
  const up = (snapshot?.change24h ?? 0) >= 0
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        backgroundColor: OBSIDIAN,
        // A lighter edge, so the widget doesn't vanish into a dark wallpaper.
        borderColor: '#3a3a3a',
        borderRadius: 24,
        borderWidth: 1,
        flexDirection: 'column',
        height: 'match_parent',
        justifyContent: 'space-between',
        padding: 16,
        width: 'match_parent',
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
        <TextWidget
          text={BRAND.name.toUpperCase()}
          style={{ color: SAND, fontSize: 11, fontWeight: '600', letterSpacing: 0.05 }}
        />
        <TextWidget
          text={
            snapshot
              ? new Date(snapshot.updatedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
              : ''
          }
          style={{ color: MUTED, fontSize: 11 }}
        />
      </FlexWidget>
      {snapshot ? (
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={formatUsd(snapshot.value)} style={{ color: PEARL, fontSize: 28, fontWeight: '600' }} />
          <TextWidget
            text={`${formatGain(snapshot.change24h)} today${snapshot.unrealized === null ? '' : ` · ${formatGain(snapshot.unrealized)} unrealized`}`}
            style={{ color: up ? SAND : PEARL, fontSize: 13, fontWeight: '500' }}
          />
          {snapshot.realized === null || snapshot.realized === undefined ? null : (
            <TextWidget
              text={`${formatGain(snapshot.realized)} realized this year`}
              style={{ color: snapshot.realized >= 0 ? SAND : PEARL, fontSize: 12 }}
            />
          )}
        </FlexWidget>
      ) : (
        <TextWidget text="Open the app and sign in to see your holdings here." style={{ color: MUTED, fontSize: 13 }} />
      )}
      <TextWidget
        text={
          snapshot?.movers.length
            ? snapshot.movers
                .map((m) => `${m.symbol} ${m.change24h > 0 ? '+' : '−'}${Math.abs(m.change24h).toFixed(1)}%`)
                .join('   ')
            : 'Data by CoinGecko API'
        }
        style={{ color: MUTED, fontSize: 12 }}
        maxLines={1}
      />
    </FlexWidget>
  )
}
