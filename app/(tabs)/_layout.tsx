import { Feather } from '@expo/vector-icons'
import { Redirect, Tabs } from 'expo-router'
import type { ComponentProps } from 'react'
import { Pressable, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '@/components/motion'
import { colors, fonts, radius, sideInset, TAB_BAR_HEIGHT } from '@/constants/app-styles'
import { useSession } from '@/features/session/session-provider'

const ICON: Record<string, keyof typeof Feather.glyphMap> = { home: 'home', pnl: 'bar-chart-2', journal: 'book-open', settings: 'settings' }
type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]

// The signed-in app: four tabs under a floating bar, as wallet apps do.
export default function TabsLayout() {
  const { ready, session } = useSession()
  if (ready && !session) return <Redirect href="/" />
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="pnl" options={{ title: 'P&L' }} />
      <Tabs.Screen name="journal" options={{ title: 'Journal' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  )
}

function TabBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const side = sideInset(useWindowDimensions().width)
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderColor: colors.border,
        borderRadius: radius.pill,
        borderWidth: 1,
        bottom: Math.max(insets.bottom, 12),
        flexDirection: 'row',
        height: TAB_BAR_HEIGHT,
        left: side,
        padding: 6,
        position: 'absolute',
        right: side,
      }}
    >
      {state.routes.map((route, i) => {
        const focused = state.index === i
        const label = descriptors[route.key].options.title ?? route.name
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={() => {
              if (focused) return
              haptic('selection')
              navigateToTab(route.key)
            }}
            style={{
              alignItems: 'center',
              backgroundColor: focused ? colors.cardRaised : 'transparent',
              borderRadius: radius.pill,
              flex: 1,
              gap: 2,
              justifyContent: 'center',
            }}
          >
            <Feather name={ICON[route.name] ?? 'circle'} size={20} color={focused ? colors.text : colors.faint} />
            <Text style={{ color: focused ? colors.text : colors.faint, fontFamily: fonts.medium, fontSize: 11 }}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
