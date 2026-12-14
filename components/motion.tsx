import * as Haptics from 'expo-haptics'
import { ReactNode, useEffect, useRef, useState } from 'react'
import { Pressable, PressableProps, StyleProp, Text, TextStyle, ViewStyle } from 'react-native'
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { colors } from '@/constants/app-styles'

// Small motion kit: entrances, press feedback, skeletons and counting numbers.
// Everything respects the system's reduce-motion setting.

const SPRING = { damping: 18, stiffness: 220, mass: 0.6 }

// Slides and fades a block in; `index` staggers a list of blocks.
export function Appear({
  children,
  index = 0,
  style,
}: {
  children: ReactNode
  index?: number
  style?: StyleProp<ViewStyle>
}) {
  const reduced = useReducedMotion()
  return (
    <Animated.View
      entering={
        reduced
          ? undefined
          : // A short rise (8 px, not the default 25) so blocks settle rather than slide.
            FadeInDown.delay(Math.min(index, 8) * 50)
              .duration(320)
              .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })
      }
      style={style}
    >
      {children}
    </Animated.View>
  )
}

export type Feedback = 'light' | 'medium' | 'selection' | 'none'

export function haptic(kind: Feedback | 'success' | 'error') {
  if (kind === 'none') return
  const run =
    kind === 'selection'
      ? Haptics.selectionAsync()
      : kind === 'success'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : kind === 'error'
          ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
          : Haptics.impactAsync(
              kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
            )
  run.catch(() => undefined)
}

// A Pressable that springs down a little under the finger and ticks the haptics.
export function PressableScale({
  children,
  style,
  feedback = 'light',
  scaleTo = 0.97,
  onPressIn,
  onPressOut,
  ...props
}: PressableProps & { style?: StyleProp<ViewStyle>; feedback?: Feedback; scaleTo?: number; children: ReactNode }) {
  const scale = useSharedValue(1)
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  return (
    <Pressable
      {...props}
      onPressIn={(e) => {
        scale.set(withSpring(scaleTo, SPRING))
        haptic(feedback)
        onPressIn?.(e)
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, SPRING))
        onPressOut?.(e)
      }}
    >
      <Animated.View style={[style, animated]}>{children}</Animated.View>
    </Pressable>
  )
}

// A placeholder block that breathes while content loads.
export function Skeleton({
  width = '100%',
  height = 14,
  radius = 8,
  style,
}: {
  width?: number | `${number}%`
  height?: number
  radius?: number
  style?: StyleProp<ViewStyle>
}) {
  const opacity = useSharedValue(0.35)
  useEffect(() => {
    opacity.set(withRepeat(withSequence(withTiming(0.8, { duration: 700 }), withTiming(0.35, { duration: 700 })), -1))
  }, [opacity])
  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }))
  return (
    <Animated.View
      style={[{ backgroundColor: colors.cardRaised, borderRadius: radius, height, width }, style, animated]}
    />
  )
}

// Counts from the previous value to the new one when it changes.
export function CountUp({
  value,
  format,
  style,
}: {
  value: number
  format: (n: number) => string
  style?: StyleProp<TextStyle>
}) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(0)
  const from = useRef(0)

  useEffect(() => {
    if (reduced) return
    const start = from.current
    const began = Date.now()
    const duration = 700
    let frame = 0
    const tick = () => {
      const t = Math.min(1, (Date.now() - began) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setShown(start + (value - start) * eased)
      if (t < 1) frame = requestAnimationFrame(tick)
      else from.current = value
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, reduced])

  return (
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[{ flexShrink: 1 }, style]}>
      {format(reduced ? value : shown)}
    </Text>
  )
}

// Grows a bar from zero to its height.
export function GrowBar({ height, color, index = 0 }: { height: number; color: string; index?: number }) {
  const h = useSharedValue(0)
  useEffect(() => {
    h.set(withTiming(height, { duration: 520 + index * 30, easing: Easing.out(Easing.cubic) }))
  }, [h, height, index])
  const animated = useAnimatedStyle(() => ({ height: h.get() }))
  return <Animated.View style={[{ backgroundColor: color, borderRadius: 4, width: '100%' }, animated]} />
}
