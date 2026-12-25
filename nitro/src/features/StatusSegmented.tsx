// Ported from src/components/StatusSegmented.tsx.
//
// Circle Home puts Actions, Projects, and Notes on this row beside the
// filter. The pills stay compact and nowrap so Notes cannot drop onto a
// second line on a 375pt iPhone. Accessibility props are dropped.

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
        flexWrap: 'nowrap',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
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
              flexShrink: 0,
              gap: spacing.xs,
              minHeight: 40,
              paddingVertical: 6,
              paddingHorizontal: spacing.sm,
              borderWidth: 1,
            }}
            style={{
              background: active ? colors.brand : colors.surfaceAlt,
              borderColor: active ? colors.brand : colors.hairline,
              cornerRadius: radii.pill,
            }}
          >
            <Text
              variant="bodyMedium"
              size={14}
              lineHeight={18}
              color={active ? colors.onBrand : colors.inkSoft}
              numberOfLines={1}
            >
              {label}
            </Text>
            {count === undefined ? null : (
              <View layout={{ minWidth: 16, alignItems: 'center', flexShrink: 0 }}>
                <Text
                  variant="meta"
                  size={12}
                  lineHeight={16}
                  color={active ? colors.onBrand : colors.inkFaint}
                  numberOfLines={1}
                >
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
