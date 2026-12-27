import { View } from 'nitro-ui-renderer'
import { useMemo, useState } from 'react'

import { useTasks } from '@/data/tasks'
import { CircleBadge, SheetInput } from '@/features/today/parts'
import { useIsWide } from '@/hooks/useIsWide'
import { sortTasksByUrgency } from '@/lib/board'
import { MINE_VIEW_ID } from '@/lib/mine'
import type { TaskWithRefs } from '@/lib/types'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'

/**
 * Bottom sheet for putting an existing action on the day. The list is My
 * Actions: open actions in the same urgency order, filtered by the search bar.
 */
export function PickActionSheet({
  visible,
  takenTaskIds,
  onPick,
  onClose,
}: {
  visible: boolean
  takenTaskIds: ReadonlySet<string>
  onPick: (task: TaskWithRefs) => void
  onClose: () => void
}) {
  const colors = useColors()
  const isWide = useIsWide()
  const { data: tasks = [], isLoading } = useTasks(MINE_VIEW_ID)
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()

  const choices = useMemo(() => {
    const open = tasks.filter((task) => task.status !== 'done' && !takenTaskIds.has(task.id))
    const ordered = sortTasksByUrgency(open)
    if (!term) return ordered
    return ordered.filter((task) => task.title.toLowerCase().includes(term))
  }, [tasks, takenTaskIds, term])

  return (
    <FadeSheet
      visible={visible}
      wide={isWide}
      scroll
      onClose={onClose}
      onClosed={() => setSearch('')}
    >
      <SheetBottom
        layout={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md }}
        style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
          <Text variant="sectionHeading" layout={{ flex: 1 }}>
            Add an action
          </Text>
          <Pressable onPress={onClose} layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={24} color={colors.inkSoft} />
          </Pressable>
        </View>
        <SheetInput value={search} onChangeText={setSearch} placeholder="Search your actions" autoFocus />
        {isLoading ? (
          <View layout={{ alignItems: 'center', paddingVertical: spacing.lg }}>
            <Spinner color={colors.brand} />
          </View>
        ) : choices.length === 0 ? (
          <Text variant="meta" color={colors.inkSoft}>
            {term ? 'No actions match that search.' : 'No open actions to add.'}
          </Text>
        ) : (
          choices.map((task) => (
            <Pressable
              key={task.id}
              onPress={() => onPick(task)}
              layout={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingVertical: spacing.sm,
                paddingHorizontal: spacing.md,
              }}
              style={{ background: colors.surfaceAlt, cornerRadius: radii.button }}
            >
              <Icon name="add-circle-outline" size={16} color={colors.brand} />
              <View layout={{ flex: 1, gap: 2 }}>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {task.title}
                </Text>
                <CircleBadge name={task.space?.name ?? 'Circle'} color={task.space?.color ?? null} />
              </View>
            </Pressable>
          ))
        )}
      </SheetBottom>
    </FadeSheet>
  )
}
