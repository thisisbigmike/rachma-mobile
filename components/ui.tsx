import { Image } from 'expo-image'
import { ReactNode, useEffect, useState } from 'react'
import { ActivityIndicator, LayoutChangeEvent, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { haptic, PressableScale } from '@/components/motion'
import { appStyles, colors, fonts, radius } from '@/constants/app-styles'
import { formatError } from '@/utils/format-error'

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[appStyles.card, style]}>{children}</View>
}

// A label on the left and a value on the right.
export function Line({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  const color = tone === 'good' ? colors.accent : colors.text
  return (
    <View style={appStyles.row}>
      <Text style={appStyles.muted}>{label}</Text>
      <Text style={[appStyles.text, appStyles.num, { color }]}>{value}</Text>
    </View>
  )
}

type ButtonProps = {
  title: string
  onPress: () => void | Promise<unknown>
  variant?: 'primary' | 'secondary'
  disabled?: boolean
}

// Runs an async action, shows a spinner while it runs and the error if it fails.
// Primary is a crimson block; secondary is an outlined button, as on rachma.
export function Button({ title, onPress, variant = 'primary', disabled }: ButtonProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const primary = variant === 'primary'

  async function run() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onPress()
    } catch (e) {
      haptic('error')
      setError(formatError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={appStyles.stack}>
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ busy, disabled }}
        disabled={disabled || busy}
        feedback={primary ? 'medium' : 'light'}
        onPress={() => void run()}
        style={{
          alignItems: 'center',
          backgroundColor: primary ? colors.brand : 'transparent',
          borderColor: primary ? colors.brand : colors.borderStrong,
          borderRadius: radius.control,
          borderWidth: 1,
          justifyContent: 'center',
          minHeight: 50,
          opacity: disabled ? 0.5 : 1,
          paddingHorizontal: 20,
        }}
      >
        {busy ? (
          <ActivityIndicator color={primary ? colors.onBrand : colors.text} />
        ) : (
          <Text
            style={{ color: primary ? colors.onBrand : colors.text, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center' }}
          >
            {title}
          </Text>
        )}
      </PressableScale>
      {error ? <Text style={[appStyles.muted, appStyles.textDanger]}>{error}</Text> : null}
    </View>
  )
}

// A row of options with a pill that slides to the selected one.
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({})
  const x = useSharedValue(0)
  const width = useSharedValue(0)
  const current = layouts[String(value)]

  useEffect(() => {
    if (!current) return
    const first = width.get() === 0
    x.set(first ? current.x : withSpring(current.x, { damping: 20, stiffness: 240 }))
    width.set(first ? current.width : withSpring(current.width, { damping: 20, stiffness: 240 }))
  }, [current, x, width])

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }], width: width.get() }))
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const { x: lx, width: lw } = e.nativeEvent.layout
    setLayouts((prev) =>
      prev[key]?.x === lx && prev[key]?.width === lw ? prev : { ...prev, [key]: { x: lx, width: lw } },
    )
  }

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: colors.card,
        borderColor: colors.border,
        borderRadius: radius.pill,
        borderWidth: 1,
        flexDirection: 'row',
        padding: 4,
      }}
    >
      {current ? (
        <Animated.View
          style={[
            {
              backgroundColor: colors.text,
              borderRadius: radius.pill,
              bottom: 4,
              left: 0,
              position: 'absolute',
              top: 4,
            },
            pill,
          ]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onLayout={measure(String(o.value))}
            onPress={() => {
              if (selected) return
              haptic('selection')
              onChange(o.value)
            }}
            style={{ paddingHorizontal: 16, paddingVertical: 9 }}
          >
            <Text style={{ color: selected ? colors.background : colors.muted, fontFamily: fonts.medium, fontSize: 14 }}>
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

// A token's logo from CoinGecko, or its first letter when there isn't one.
export function TokenAvatar({
  image,
  symbol,
  size = 32,
}: {
  image: string | null | undefined
  symbol: string
  size?: number
}) {
  const [failed, setFailed] = useState(false)
  const frame = { borderRadius: size / 2, height: size, width: size }
  if (image && !failed) {
    return (
      <Image
        source={image}
        style={[frame, { backgroundColor: colors.cardRaised }]}
        transition={150}
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <View style={[frame, { alignItems: 'center', backgroundColor: colors.cardRaised, justifyContent: 'center' }]}>
      <Text style={{ color: colors.muted, fontSize: size * 0.4, fontFamily: fonts.semibold }}>
        {symbol.slice(0, 1).toUpperCase()}
      </Text>
    </View>
  )
}

export function DataByCoinGecko() {
  return <Text style={[appStyles.muted, { color: colors.faint, textAlign: 'center' }]}>Data by CoinGecko API</Text>
}
