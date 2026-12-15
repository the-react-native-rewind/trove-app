// Ported from src/components/MineMenuSheet.tsx. Accessibility props dropped.

import { hapticLight } from '@/lib/haptics'
import { useNav } from '@/nav/navigation'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

/** Settings sheet for the Mine view. A list so more rows can be added later. */
export function MineMenuSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useColors()
  const nav = useNav()

  return (
    <FadeSheet visible={visible} onClose={onClose} scroll>
      <SheetBottom
        layout={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm }}
        style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
      >
        <Text variant="sectionHeading">My Actions</Text>
        <Pressable
          onPress={() => {
            hapticLight()
            onClose()
            nav.open('/mine/completed')
          }}
          layout={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.sm,
          }}
        >
          <Icon name="checkmark-circle-outline" size={22} color={colors.ink} />
          <Text variant="bodyMedium" layout={{ flex: 1 }}>
            Completed actions
          </Text>
          <Icon name="chevron-forward" size={18} color={colors.inkFaint} />
        </Pressable>
      </SheetBottom>
    </FadeSheet>
  )
}
