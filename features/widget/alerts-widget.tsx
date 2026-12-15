'use no memo'
// The widget library calls these as plain functions, outside React, so the
// React Compiler must leave them alone.

import { FlexWidget, TextWidget } from 'react-native-android-widget'
import { BRAND } from '@/constants/brand'
import type { AlertsSnapshot } from '@/features/widget/alerts-snapshot'

// Price alerts at a glance: the watched tokens' prices, today's move, and how
// far each is from its alert line. Tapping opens the alerts screen.

const OBSIDIAN = '#161616'
const EDGE = '#3a3a3a'
const PEARL = '#f2f1ed'
const SAND = '#b38f6f'
const MUTED = '#a8a49d'
const CRIMSON_TEXT = '#e07a86'

export function AlertsWidget({ snapshot }: { snapshot: AlertsSnapshot | null }) {
  const rows = snapshot?.rows ?? []
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'rachma://alerts' }}
      style={{
        backgroundColor: OBSIDIAN,
        borderColor: EDGE,
        borderRadius: 24,
        borderWidth: 1,
        flexDirection: 'column',
        height: 'match_parent',
        padding: 14,
        width: 'match_parent',
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, width: 'match_parent' }}>
        <TextWidget text={`${BRAND.name.toUpperCase()} · PRICE ALERTS`} style={{ color: SAND, fontSize: 11, fontWeight: '600' }} />
        <TextWidget
          text={snapshot ? new Date(snapshot.updatedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''}
          style={{ color: MUTED, fontSize: 11 }}
        />
      </FlexWidget>
      {rows.length ? (
        rows.map((r, i) => (
          <FlexWidget key={i} style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, width: 'match_parent' }}>
            <FlexWidget style={{ flexDirection: 'column' }}>
              <TextWidget text={r.symbol} style={{ color: PEARL, fontSize: 14, fontWeight: '600' }} maxLines={1} />
              <TextWidget text={r.toLine} style={{ color: MUTED, fontSize: 11 }} maxLines={1} />
            </FlexWidget>
            <FlexWidget style={{ alignItems: 'flex-end', flexDirection: 'column' }}>
              <TextWidget text={r.price} style={{ color: PEARL, fontSize: 14, fontWeight: '600' }} />
              <TextWidget text={r.change} style={{ color: r.up ? SAND : CRIMSON_TEXT, fontSize: 11 }} />
            </FlexWidget>
          </FlexWidget>
        ))
      ) : (
        <TextWidget text="Tap to set a price alert on any Solana token." style={{ color: MUTED, fontSize: 13 }} />
      )}
    </FlexWidget>
  )
}
