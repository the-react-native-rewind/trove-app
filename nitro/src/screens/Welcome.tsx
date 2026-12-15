import { useSafeAreaInsets, View } from 'nitro-ui-renderer'
import { useEffect } from 'react'

import { track } from '@/lib/analytics'
import { useNav } from '@/nav/navigation'
import { spacing, spaceAccents } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Text } from '@/ui/Text'

// The logo: three overlapping circles, in the same proportions as the splash
// and the app icon. NitroUI has no blend modes, so where the Expo app
// multiplies the circles this lets them show through each other instead.
const MARK_DOT = 40
const MARK_SIZE = 62
const MARK_DOTS = [
  { color: spaceAccents.sage, x: -8.7, y: -6.7 }, // sage
  { color: spaceAccents.honey, x: 8.7, y: -6.7 }, // honey
  { color: spaceAccents.terracotta, x: 0, y: 9.7 }, // terracotta
]

function LogoMark() {
  const origin = (MARK_SIZE - MARK_DOT) / 2
  return (
    <View layout={{ width: MARK_SIZE, height: MARK_SIZE }}>
      {MARK_DOTS.map((dot) => (
        <View
          key={dot.color}
          layout={{
            position: 'absolute',
            width: MARK_DOT,
            height: MARK_DOT,
            left: origin + dot.x,
            top: origin + dot.y,
          }}
          style={{ background: dot.color, cornerRadius: MARK_DOT / 2, opacity: 0.82 }}
        />
      ))}
    </View>
  )
}

/**
 * The signed-out landing. It carries the same promise as the homepage, so
 * someone arriving from there finds the thing they tapped for.
 */
export function Welcome() {
  const colors = useColors()
  const nav = useNav()
  useEffect(() => {
    track('onboarding_step_viewed', { step: 'welcome', step_index: 0 })
  }, [])
  const insets = useSafeAreaInsets()

  return (
    <View
      layout={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom, paddingHorizontal: spacing.xl }}
      style={{ background: colors.paper }}
    >
      <View layout={{ flex: 1, justifyContent: 'center' }}>
        <View
          layout={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginBottom: spacing.xxl,
            // The mark has clear space around its circles; pull it back to the text edge.
            marginLeft: -4,
          }}
        >
          <LogoMark />
          <Text font="Fraunces_600SemiBold" size={24} color={colors.brand}>
            Trove
          </Text>
        </View>
        <Text font="Fraunces_600SemiBold" size={36} lineHeight={43}>
          Build your best day.
        </Text>
        <Text size={18} lineHeight={26} color={colors.inkSoft} layout={{ marginTop: spacing.lg }}>
          A morning that sets you up, the things that matter today, and an evening that lets you switch off.
          Ready in three minutes.
        </Text>
      </View>

      <View layout={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
        <Button label="Build my day" onPress={() => nav.push('OnboardingName')} />
        <Text variant="meta" color={colors.inkFaint} center>
          Free to start.
        </Text>
        <Button label="I already have an account" variant="ghost" onPress={() => nav.push('SignIn')} />
      </View>
    </View>
  )
}
