// One line of the day. Split out of src/components/TodayView.tsx; see
// ../TodayView.tsx for what the port changed (reordering, swipe actions).

import { View } from 'nitro-ui-renderer'

import { canMakeTodayAction, type TodayLine } from '@/lib/today'
import { colors, spacing } from '@/theme/tokens'
import { Divider } from '@/ui/Divider'
import type { DragHandle } from '@/ui/DragList'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

import { CircleBadge, rowLayout, slotLayout } from './parts'

export function TodayLineRow({
  line,
  title,
  checked,
  canBringToday,
  planningTomorrow,
  handle,
  onToggle,
  onOpen,
  onOpenMenu,
  onBringToday,
  onMakeAction,
}: {
  line: TodayLine
  title: string
  checked: boolean
  canBringToday: boolean
  planningTomorrow: boolean
  /** Drags the line up and down the day. Ticked lines have none. */
  handle: DragHandle | undefined
  onToggle: () => void
  onOpen: () => void
  onOpenMenu: () => void
  onBringToday: () => void
  onMakeAction: () => void
}) {
  return (
    <View style={{ background: colors.paper }}>
      <View layout={rowLayout}>
        <Pressable onPress={onToggle} disabled={planningTomorrow} layout={slotLayout}>
          <Icon
            name={checked ? 'checkbox' : 'square-outline'}
            size={22}
            color={checked ? colors.brand : colors.inkFaint}
          />
        </Pressable>
        {/* Holding the line opens its menu, which is also where everything the
            Expo app put behind a swipe lives. */}
        <Pressable onPress={onOpen} onLongPress={onOpenMenu} layout={{ flex: 1, paddingVertical: spacing.sm, gap: 2 }}>
          <Text variant="body" color={checked ? colors.inkFaint : colors.ink} numberOfLines={2}>
            {title}
          </Text>
          {line.routineId || line.spaceName ? (
            <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              {line.routineId ? <Icon name="repeat" size={13} color={colors.inkFaint} /> : null}
              {line.spaceName ? <CircleBadge name={line.spaceName} color={line.spaceColor ?? 'sage'} /> : null}
            </View>
          ) : null}
        </Pressable>
        {canMakeTodayAction(line) ? (
          <Pressable
            onPress={onMakeAction}
            layout={{ width: 32, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="add-circle-outline" size={18} color={colors.inkFaint} />
          </Pressable>
        ) : null}
        {canBringToday ? (
          <Pressable
            onPress={onBringToday}
            layout={{ minHeight: 44, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text variant="meta" color={colors.inkSoft}>
              Today
            </Text>
          </Pressable>
        ) : null}
        {handle ? (
          // The Expo app dragged the row by this handle, and so does this.
          <View {...handle} layout={slotLayout}>
            <Icon name="reorder-three" size={22} color={colors.inkFaint} />
          </View>
        ) : (
          <View layout={slotLayout} />
        )}
      </View>
      <Divider />
    </View>
  )
}
