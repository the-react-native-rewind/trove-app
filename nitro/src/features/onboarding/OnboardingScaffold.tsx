// Dropped from the Expo version: the back arrow's accessibility props and its
// hit slop (NitroUI has neither). The arrow's touch area is the 44-point-wide
// strip beside the dots.

import { useSafeAreaInsets, View } from 'nitro-ui-renderer'
import type { ReactNode } from 'react'

import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'

// Name, why mornings, morning, evening, the day's actions, then the day.
const TOTAL_STEPS = 6

/**
 * The calm frame every onboarding step shares: cream background, generous
 * breathing room, progress dots at the top and an optional pinned footer.
 */
export function OnboardingScaffold({
  step,
  align = 'center',
  onBack,
  children,
  footer,
}: {
  /** 1-based step, for the progress dots. Omit to hide them. */
  step?: number
  /** Where the body sits. List steps start at the top so the list can grow. */
  align?: 'center' | 'top'
  /** Shows a back arrow beside the progress dots. */
  onBack?: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  return (
    <View layout={{ flex: 1, paddingTop: insets.top + spacing.lg }} style={{ background: colors.paper }}>
      {step ? (
        <View
          layout={{
            flexDirection: 'row',
            gap: spacing.sm,
            justifyContent: 'center',
            alignItems: 'center',
            paddingVertical: spacing.md,
          }}
        >
          {onBack ? (
            <Pressable
              onPress={onBack}
              layout={{
                position: 'absolute',
                left: spacing.md,
                top: 0,
                bottom: 0,
                width: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="chevron-back" size={24} color={colors.inkSoft} />
            </Pressable>
          ) : null}
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <View
              key={i}
              layout={{ width: 7, height: 7 }}
              style={{ background: i < step ? colors.brand : colors.hairline, cornerRadius: 4 }}
            />
          ))}
        </View>
      ) : null}
      <View
        layout={{
          flex: 1,
          paddingHorizontal: spacing.xl,
          justifyContent: align === 'top' ? 'flex-start' : 'center',
        }}
      >
        {children}
      </View>
      {footer ? (
        <View
          layout={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  )
}
