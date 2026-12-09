// Actions offered under the day's lines. Split out of
// src/components/TodayView.tsx; see ../TodayView.tsx for what the port changed.

import { View } from 'nitro-ui-renderer'

import type { TodaySuggestion } from '@/data/today'
import { colors, spacing } from '@/theme/tokens'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

import { CircleBadge, rowLayout, slotLayout } from './parts'

export function SuggestionsSection({
  items,
  onAdd,
  onDismiss,
}: {
  items: readonly TodaySuggestion[]
  onAdd: (item: TodaySuggestion) => void
  onDismiss: (item: TodaySuggestion) => void
}) {
  return (
    <View layout={{ marginTop: spacing.md }}>
      <Divider />
      <Text
        variant="label"
        color={colors.inkFaint}
        layout={{ marginLeft: spacing.sm + 44, marginTop: spacing.md, marginBottom: spacing.xs }}
      >
        Suggested from Mine
      </Text>
      {items.map((item) => (
        <View key={item.taskId} style={{ background: colors.paper }}>
          <View layout={rowLayout}>
            <View layout={slotLayout} />
            <View layout={{ flex: 1, paddingVertical: spacing.sm, gap: 2 }}>
              <Text variant="body" color={colors.inkSoft} numberOfLines={2}>
                {item.title}
              </Text>
              <CircleBadge name={item.spaceName} color={item.spaceColor} />
            </View>
            <Pressable
              onPress={() => onAdd(item)}
              layout={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="add" size={22} color={colors.inkSoft} />
            </Pressable>
            <Pressable
              onPress={() => onDismiss(item)}
              layout={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="close" size={18} color={colors.inkFaint} />
            </Pressable>
          </View>
          <Divider />
        </View>
      ))}
    </View>
  )
}
