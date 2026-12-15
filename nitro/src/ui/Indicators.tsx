import { View } from 'nitro-ui-renderer'

import type { Priority } from '@/lib/types'
import { radii, resolveAccent, spacing, type as typeScale } from '@/theme/tokens'
import { useColors, useLabelChips } from '@/theme/useColors'

import { Text } from './Text'

const PRIORITY_COLOR = { high: 'priorityHigh', medium: 'priorityMedium', low: 'priorityLow' } as const

export function AccentDot({ color, size = 10 }: { color: string; size?: number }) {
  return <View layout={{ width: size, height: size }} style={{ background: resolveAccent(color), cornerRadius: size / 2 }} />
}

export function PriorityDot({ level, size = 9 }: { level: Priority | null; size?: number }) {
  const colors = useColors()
  if (!level) return null
  return (
    <View
      layout={{ width: size, height: size }}
      style={{ background: colors[PRIORITY_COLOR[level]], cornerRadius: size / 2 }}
    />
  )
}

const PROGRESS_PAD_V = 2

/**
 * Small warm pill for a task that is in progress inside the single open list.
 * `reserveHeight` is the row it shares (the urgency dot). Vertical margin
 * cancels the pill's extra height so that row, and the card, stay the same
 * height as a task that is not in progress.
 */
export function InProgressTag({ reserveHeight }: { reserveHeight?: number }) {
  const labelChips = useLabelChips()
  const pillHeight = typeScale.meta.lineHeight + PROGRESS_PAD_V * 2
  const margin = reserveHeight == null ? undefined : -((pillHeight - reserveHeight) / 2)
  return (
    <View
      layout={{ paddingHorizontal: spacing.sm, paddingVertical: PROGRESS_PAD_V, flexShrink: 0, marginVertical: margin }}
      style={{ background: labelChips.content.bg, cornerRadius: radii.pill }}
    >
      <Text variant="meta" color={labelChips.content.text}>
        In progress
      </Text>
    </View>
  )
}

export function SpaceTag({ name, color }: { name: string; color: string }) {
  const colors = useColors()
  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs + 1,
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
        alignSelf: 'flex-start',
        maxWidth: '60%',
      }}
      style={{ background: colors.surfaceAlt, cornerRadius: radii.pill }}
    >
      <AccentDot color={color} size={7} />
      <Text variant="meta" color={colors.inkSoft} numberOfLines={1}>
        {name}
      </Text>
    </View>
  )
}
