// One line of the day. Split out of src/components/TodayView.tsx; see
// ../TodayView.tsx for what the port changed (reordering, swipe actions).
//
// Planner: a focus pick is a mark on the line, a green edge down its left
// side, with its focus circles (`below`) under the title.

import { View } from 'nitro-ui-renderer'
import { type ReactNode, useEffect, useState } from 'react'

import { canMakeTodayAction, type TodayLine } from '@/lib/today'
import { colors, spacing } from '@/theme/tokens'
import { Divider } from '@/ui/Divider'
import type { DragHandle } from '@/ui/DragList'
import { FADE_IN_DOWN, FadeIn } from '@/ui/FadeIn'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

import { CircleBadge, rowLayout, slotLayout } from './parts'

// Lines that have a row on screen, counted by key. Two things mount a row
// again for a line that is already in view: ticking it, which moves it between
// the done run and the drag list, and saving a line just written, which swaps
// its pending id for the stored one. Such a row does not enter a second time.
const onScreen = new Map<string, number>()

function hold(key: string) {
  onScreen.set(key, (onScreen.get(key) ?? 0) + 1)
}

function release(key: string) {
  const left = (onScreen.get(key) ?? 1) - 1
  if (left > 0) onScreen.set(key, left)
  else onScreen.delete(key)
}

/** Whether this row is the line's first on screen, and so fades in. Decided as it mounts. */
function useEnters(line: TodayLine): boolean {
  const byId = `id:${line.day}:${line.id}`
  // A pending line keeps its creation time when it takes its stored id.
  const byBirth = `at:${line.day}:${line.createdAt}`
  // Rows leaving in this render are still counted here. Their effects have not been cleaned up yet.
  const [enters] = useState(() => !onScreen.has(byId) && !onScreen.has(byBirth))
  useEffect(() => {
    hold(byId)
    hold(byBirth)
    return () => {
      release(byId)
      release(byBirth)
    }
  }, [byId, byBirth])
  return enters
}

export function TodayLineRow({
  line,
  index,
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
  focused,
  below,
}: {
  line: TodayLine
  /** Where the line sits in the day. Later rows enter a little later, up to the tenth. */
  index: number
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
  /** One of the day's focus picks. */
  focused?: boolean
  /** Under the title: focus circles and the session control. */
  below?: ReactNode
}) {
  const enters = useEnters(line)

  return (
    // Rises in as the Expo row did. The delay is counted from its place in the day.
    <FadeIn enabled={enters} delay={Math.min(index, 10) * 24} duration={260} offsetY={FADE_IN_DOWN}>
      <View style={{ background: colors.paper }}>
        {focused ? (
          <View
            isUserInteractionEnabled={false}
            layout={{ position: 'absolute', left: 0, top: 6, bottom: 6, width: 3 }}
            style={{ background: checked ? colors.inkFaint : colors.brand, cornerRadius: 2 }}
          />
        ) : null}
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
          <View layout={{ flex: 1, paddingVertical: below ? spacing.xs : 0 }}>
          <Pressable onPress={onOpen} onLongPress={onOpenMenu} layout={{ paddingVertical: spacing.sm, gap: 2 }}>
            <Text variant="body" color={checked ? colors.inkFaint : colors.ink} strikethrough={checked} numberOfLines={2}>
              {title}
            </Text>
            {line.routineId || line.spaceName ? (
              <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {line.routineId ? <Icon name="repeat" size={13} color={colors.inkFaint} /> : null}
                {line.spaceName ? <CircleBadge name={line.spaceName} color={line.spaceColor ?? 'sage'} /> : null}
              </View>
            ) : null}
          </Pressable>
          {below}
          </View>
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
    </FadeIn>
  )
}
