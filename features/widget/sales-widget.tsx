'use no memo'
// The widget library calls these as plain functions, outside React, so the
// React Compiler must leave them alone.

import { FlexWidget, TextWidget } from 'react-native-android-widget'
import { BRAND } from '@/constants/brand'
import type { SalesSnapshot } from '@/features/widget/sales-snapshot'

// The merchant's widget: today's takings in local money and USDC, the last
// sale, and a Charge button that opens a new charge.

const OBSIDIAN = '#161616'
const EDGE = '#3a3a3a'
const PEARL = '#f2f1ed'
const SAND = '#b38f6f'
const MUTED = '#a8a49d'
const CRIMSON = '#710014'

export function SalesWidget({ snapshot }: { snapshot: SalesSnapshot | null }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'rachma://ledger' }}
      style={{
        backgroundColor: OBSIDIAN,
        borderColor: EDGE,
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
        <TextWidget text={`${BRAND.name.toUpperCase()} · SALES TODAY`} style={{ color: SAND, fontSize: 11, fontWeight: '600' }} />
        <TextWidget text={snapshot ? `${snapshot.count} paid` : ''} style={{ color: MUTED, fontSize: 11 }} />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'column' }}>
        <TextWidget text={snapshot?.headline ?? '0 USDC'} style={{ color: PEARL, fontSize: 28, fontWeight: '600' }} maxLines={1} />
        <TextWidget text={snapshot?.subline ?? 'Charge a customer to see your takings here.'} style={{ color: MUTED, fontSize: 12 }} maxLines={1} />
      </FlexWidget>
      <FlexWidget style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
        <TextWidget text={snapshot?.last ?? ''} style={{ color: MUTED, fontSize: 12 }} maxLines={1} />
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'rachma://charge' }}
          style={{ backgroundColor: CRIMSON, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 }}
        >
          <TextWidget text="Charge" style={{ color: PEARL, fontSize: 13, fontWeight: '600' }} />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  )
}
