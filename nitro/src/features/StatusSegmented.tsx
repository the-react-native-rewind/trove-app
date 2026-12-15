// Ported from src/components/StatusSegmented.tsx.
//
// Dropped: horizontal scrolling of the tab row (the kit's Scroll is vertical
// only). The row wraps instead, which no caller reaches: every use has two
// tabs. Accessibility props are dropped too.

import { View } from 'nitro-ui-renderer'

import { hapticLight } from '@/lib/haptics'
import { LIST_STATUSES, type ListStatus } from '@/lib/types'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

export function SegmentTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: T; label: string; count?: number }[]
  value: T
  onChange: (key: T) => void
}) {
  const colors = useColors()
  return (
    <View
      layout={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
      }}
    >
      {options.map(({ key, label, count }) => {
        const active = key === value
        return (
          <Pressable
            key={key}
            onPress={() => {
              if (!active) hapticLight()
              onChange(key)
            }}
            layout={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs + 2,
              paddingVertical: spacing.sm,
              paddingHorizontal: spacing.md,
              borderWidth: 1,
            }}
            style={{
              background: active ? colors.brand : colors.surfaceAlt,
              borderColor: active ? colors.brand : colors.hairline,
              cornerRadius: radii.pill,
            }}
          >
            <Text variant="bodyMedium" color={active ? colors.onBrand : colors.inkSoft}>
              {label}
            </Text>
            {count === undefined ? null : (
              <View layout={{ minWidth: 18, alignItems: 'center' }}>
                <Text variant="meta" color={active ? colors.onBrand : colors.inkFaint}>
                  {count}
                </Text>
              </View>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

export function StatusSegmented({
  value,
  counts,
  onChange,
}: {
  value: ListStatus
  counts: Record<ListStatus, number>
  onChange: (status: ListStatus) => void
}) {
  return (
    <SegmentTabs
      options={LIST_STATUSES.map(({ key, label }) => ({ key, label, count: counts[key] ?? 0 }))}
      value={value}
      onChange={onChange}
    />
  )
}
