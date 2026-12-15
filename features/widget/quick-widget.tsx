'use no memo'
// The widget library calls these as plain functions, outside React, so the
// React Compiler must leave them alone.

import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget'
import { BRAND } from '@/constants/brand'
import type { WidgetSnapshot } from '@/features/widget/widget-snapshot'
import { formatUsd } from '@/utils/format-usd'

// Pay or get paid from the home screen: the wallet's dollar balance (hidden
// when the user hides it in the app) and one tap into scan, tap, charge or receive.

const OBSIDIAN = '#161616'
const RAISED = '#292929'
const EDGE = '#3a3a3a'
const PEARL = '#f2f1ed'
const SAND = '#b38f6f'
const MUTED = '#a8a49d'
const CRIMSON = '#710014'

// Feather icons, drawn in pearl.
const icon = (paths: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${PEARL}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`
const ICONS = {
  scan: icon('<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>'),
  tap: icon('<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M4.93 19.07a10 10 0 0 1 0-14.14"/>'),
  charge: icon('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'),
  receive: icon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'),
}

function Action({ label, svg, uri, primary }: { label: string; svg: string; uri: string; primary?: boolean }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{ alignItems: 'center', flex: 1, flexDirection: 'column' }}
    >
      <FlexWidget
        style={{
          alignItems: 'center',
          backgroundColor: primary ? CRIMSON : RAISED,
          borderRadius: 16,
          height: 44,
          justifyContent: 'center',
          width: 44,
        }}
      >
        <SvgWidget svg={svg} style={{ height: 20, width: 20 }} />
      </FlexWidget>
      <TextWidget text={label} style={{ color: PEARL, fontSize: 12, marginTop: 4 }} />
    </FlexWidget>
  )
}

export function QuickWidget({ snapshot, hidden }: { snapshot: WidgetSnapshot | null; hidden: boolean }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        backgroundColor: OBSIDIAN,
        borderColor: EDGE,
        borderRadius: 24,
        borderWidth: 1,
        flexDirection: 'column',
        height: 'match_parent',
        justifyContent: 'space-between',
        padding: 14,
        width: 'match_parent',
      }}
    >
      <FlexWidget style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
        <TextWidget text={BRAND.name.toUpperCase()} style={{ color: SAND, fontSize: 11, fontWeight: '600' }} />
        <TextWidget
          text={snapshot ? (hidden ? '••••••' : formatUsd(snapshot.value)) : 'Open to sign in'}
          style={{ color: snapshot ? PEARL : MUTED, fontSize: 15, fontWeight: '600' }}
        />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>
        <Action label="Scan" svg={ICONS.scan} uri="rachma://pay" primary />
        <Action label="Tap" svg={ICONS.tap} uri="rachma://pay?mode=nfc" />
        <Action label="Charge" svg={ICONS.charge} uri="rachma://charge" />
        <Action label="Receive" svg={ICONS.receive} uri="rachma://receive" />
      </FlexWidget>
    </FlexWidget>
  )
}
