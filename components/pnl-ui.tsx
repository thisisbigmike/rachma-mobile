import { Text, View } from 'react-native'
import { appStyles, colors, radius } from '@/constants/app-styles'
import { formatGain } from '@/utils/format-usd'

// Small building blocks shared by the Now, Year and Journal views.

export function Stat({
  label,
  value,
  tone,
  detail,
}: {
  label: string
  value: string
  tone?: 'good' | 'bad'
  detail?: string
}) {
  // Gains read in sand; a loss keeps pearl ink and its minus sign (crimson text can't be read on obsidian).
  const color = tone === 'good' ? colors.accent : colors.text
  return (
    <View style={[appStyles.card, { flexBasis: '47%', flexGrow: 1, gap: 6, padding: 16 }]}>
      <Text style={appStyles.label}>{label}</Text>
      <Text style={[appStyles.num, { color, fontSize: 19 }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {detail ? <Text style={[appStyles.muted, { color: colors.faint }]}>{detail}</Text> : null}
    </View>
  )
}

// A filled status pill, as in Crimson Depth: sand for a gain, crimson for a loss.
export function Pill({ value, percent, suffix = '' }: { value: number; percent?: boolean; suffix?: string }) {
  const up = value >= 0
  const text = percent
    ? `${up ? '+' : '−'}${Math.abs(value).toFixed(Math.abs(value) < 10 ? 1 : 0)}%`
    : formatGain(value)
  return (
    <View
      style={{
        backgroundColor: up ? colors.accent : colors.brand,
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}
    >
      <Text style={[appStyles.num, { color: up ? colors.onAccent : colors.onBrand, fontSize: 13 }]}>
        {text}
        {suffix}
      </Text>
    </View>
  )
}
