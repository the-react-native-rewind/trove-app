// Ported from src/components/CircleMenuSheet.tsx. Accessibility props dropped.

import { hapticLight } from '@/lib/haptics'
import { useNav } from '@/nav/navigation'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon, type IconName } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

type MenuItem = {
  key: string
  label: string
  icon: IconName
  href: string
}

/** Circle options, as a list so another row can be added later. */
export function circleMenuItems(spaceId: string): MenuItem[] {
  return [
    {
      key: 'settings',
      label: 'Circle settings',
      icon: 'settings-outline',
      href: `/space/${spaceId}/settings`,
    },
    {
      key: 'members',
      label: 'Members',
      icon: 'people-outline',
      href: `/space/${spaceId}/members`,
    },
    {
      key: 'analytics',
      label: 'Analytics',
      icon: 'stats-chart-outline',
      href: `/space/${spaceId}/analytics`,
    },
    {
      key: 'completed',
      label: 'Completed actions',
      icon: 'checkmark-circle-outline',
      href: `/space/${spaceId}/completed`,
    },
  ]
}

export function CircleMenuSheet({
  visible,
  spaceId,
  onClose,
}: {
  visible: boolean
  spaceId: string
  onClose: () => void
}) {
  const colors = useColors()
  const nav = useNav()
  const items = circleMenuItems(spaceId)

  return (
    <FadeSheet visible={visible} onClose={onClose} scroll>
      <SheetBottom
        layout={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm }}
        style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
      >
        <Text variant="sectionHeading">Circle</Text>
        {items.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => {
              hapticLight()
              onClose()
              nav.open(item.href)
            }}
            layout={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingVertical: spacing.md,
              paddingHorizontal: spacing.sm,
            }}
          >
            <Icon name={item.icon} size={22} color={colors.ink} />
            <Text variant="bodyMedium" layout={{ flex: 1 }}>
              {item.label}
            </Text>
            <Icon name="chevron-forward" size={18} color={colors.inkFaint} />
          </Pressable>
        ))}
      </SheetBottom>
    </FadeSheet>
  )
}
