import { StyleSheet } from 'react-native'

// Rachma's Crimson Depth design system, dark theme: obsidian ground, pearl ink,
// warm sand and deep crimson. Colour arrives only as solid blocks and filled
// pills: sand for gains and "ok", crimson for losses and "bad". Crimson is never
// text on obsidian (it fails contrast), so brand text is sand.
export const colors = {
  background: '#161616',
  card: '#1f1f1f',
  cardRaised: '#292929',
  border: '#2e2e2e',
  borderStrong: 'rgba(242, 241, 237, 0.28)',
  text: '#f2f1ed',
  muted: '#a8a49d',
  faint: '#8f8b84',
  // sand: gains, "ok" pills, brand text and focus
  accent: '#b38f6f',
  onAccent: '#161616',
  // crimson: primary buttons, losses and "bad" pills
  brand: '#710014',
  brandHover: '#8a0019',
  onBrand: '#f2f1ed',
}

// The floating tab bar's height, and the room screens leave under their content for it.
export const TAB_BAR_HEIGHT = 68
export const TAB_BAR_SPACE = 120

// Content stops growing past phone width, so tablets and unfolded foldables
// show a centred column instead of stretched cards.
export const MAX_WIDTH = 560

// Left and right inset for bars pinned to the screen edges, keeping them in
// line with the centred column.
export function sideInset(screenWidth: number, base = 16) {
  return Math.max(base, (screenWidth - MAX_WIDTH) / 2 + base)
}

// Crimson Depth radii: inputs and buttons, cards, panels.
export const radius = { control: 8, card: 16, panel: 24, pill: 999 }

// One family, Inter, as on rachma: headings at 600, data in tabular figures.
// Bundled so the app reads the same on every phone. Android picks a weight by
// family name, not by fontWeight.
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_600SemiBold',
  mono: 'Inter_500Medium',
  monoBold: 'Inter_600SemiBold',
}

export const appStyles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    gap: 14,
    maxWidth: MAX_WIDTH,
    width: '100%',
    padding: 16,
    paddingBottom: 48,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 12,
    padding: 20,
  },
  stack: {
    gap: 8,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontFamily: fonts.semibold,
    letterSpacing: -0.3,
  },
  heading: {
    color: colors.text,
    fontSize: 16,
    fontFamily: fonts.semibold,
  },
  label: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  text: {
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  muted: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  num: {
    fontFamily: fonts.mono,
    fontVariant: ['tabular-nums'],
  },
  // Error text stays pearl: crimson can't be read on obsidian.
  textDanger: {
    color: colors.text,
  },
  textSuccess: {
    color: colors.accent,
  },
})
