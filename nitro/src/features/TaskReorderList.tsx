// Ported from ../src/components/TaskReorderList.tsx.
//
// The Expo list was dragged: react-native-draggable-flatlist, with a handle on
// each row. NitroUI has no drag-to-reorder, so each row has a "move up" and a
// "move down" button where the handle was. A press moves the row one place and
// commits exactly what a drag to that place committed: the rank between its
// new neighbours, through the same `onCommitRank`.
//
// Changed props:
// - `contentContainerStyle` is `contentPadding` (the native List's padding).
// - `refreshControl` is NitroUI's `{ refreshing, onRefresh, tintColor }`
//   object rather than a React Native element.
// - `onScrollOffsetChange` is gone: a NitroUI list reports no scroll offset.

import {
  createListDataSource,
  List,
  View,
  type EdgeInsets,
  type ListRenderers,
  type RefreshControl,
} from 'nitro-ui-renderer'
import { useEffect, useMemo, useRef, type ReactElement } from 'react'

import { hapticLight } from '@/lib/haptics'
import { rankAfterDrop } from '@/lib/rank'
import type { TaskWithRefs } from '@/lib/types'
import { colors, spacing } from '@/theme/tokens'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

const ROW_HEIGHT = 44
const BUTTON_WIDTH = 36

type Rows = {
  task: { id: string; title: string; canUp: boolean; canDown: boolean }
  empty: ReactElement
}

/**
 * Compact reorder list. The same tasks, in the same order, as the normal
 * list — title and two move buttons only. A move writes one fractional rank.
 */
export function TaskReorderList({
  tasks,
  canDragTask,
  onCommitRank,
  contentPadding,
  ListEmptyComponent,
  refreshControl,
}: {
  tasks: TaskWithRefs[]
  canDragTask: (task: TaskWithRefs) => boolean
  onCommitRank: (id: string, rank: string) => void
  contentPadding?: Partial<EdgeInsets>
  ListEmptyComponent?: ReactElement | null
  refreshControl?: RefreshControl
}) {
  const latest = useRef({ tasks, canDragTask, onCommitRank })
  latest.current = { tasks, canDragTask, onCommitRank }

  // Rows are recycled cells, so a press looks the task up by id in the
  // current list rather than trusting an index captured at render.
  const renderers = useMemo<ListRenderers<Rows>>(() => {
    function move(id: string, step: -1 | 1) {
      const current = latest.current
      const from = current.tasks.findIndex((task) => task.id === id)
      const to = from + step
      if (from < 0 || to < 0 || to >= current.tasks.length) return
      hapticLight()
      // The list as it stands after the move, as a drag reported it.
      const data = [...current.tasks]
      const [dropped] = data.splice(from, 1)
      if (!dropped || !current.canDragTask(dropped)) return
      data.splice(to, 0, dropped)
      const nextRank = rankAfterDrop(data[to - 1]?.rank, data[to + 1]?.rank)
      if (nextRank === dropped.rank) return
      current.onCommitRank(dropped.id, nextRank)
    }

    return {
      task: ({ item }) => (
        <ReorderRow
          title={item.data.title}
          onUp={item.data.canUp ? () => move(item.data.id, -1) : undefined}
          onDown={item.data.canDown ? () => move(item.data.id, 1) : undefined}
        />
      ),
      empty: ({ item }) => item.data,
    }
  }, [])

  const source = useMemo(() => createListDataSource<Rows>(), [])
  useEffect(() => () => source.release(), [source])

  const rows: Rows['task'][] = tasks.map((task, index) => {
    const canDrag = canDragTask(task)
    return {
      id: task.id,
      title: task.title,
      canUp: canDrag && index > 0,
      canDown: canDrag && index < tasks.length - 1,
    }
  })
  // `canDragTask` and the empty element are usually new on every render, so
  // the list is only handed new rows when what they show has changed.
  const shown = useRef<{ rows: Rows['task'][]; empty: ReactElement | null | undefined } | null>(null)
  useEffect(() => {
    const previous = shown.current
    const sameRows =
      previous !== null &&
      previous.rows.length === rows.length &&
      rows.every((row, index) => {
        const before = previous.rows[index]
        return (
          before !== undefined &&
          before.id === row.id &&
          before.title === row.title &&
          before.canUp === row.canUp &&
          before.canDown === row.canDown
        )
      })
    if (sameRows && (rows.length > 0 || previous.empty === ListEmptyComponent)) return
    shown.current = { rows, empty: ListEmptyComponent }
    if (rows.length === 0) {
      source.replaceData(
        ListEmptyComponent ? [{ type: 'empty' as const, key: 'empty', data: ListEmptyComponent }] : [],
      )
      return
    }
    source.replaceData(rows.map((row) => ({ type: 'task' as const, key: row.id, data: row })))
  })

  return (
    <List
      dataSource={source}
      renderers={renderers}
      estimatedItemSize={ROW_HEIGHT + 1}
      contentPadding={contentPadding}
      refreshControl={refreshControl}
      showsVerticalScrollIndicator={false}
      layout={{ flex: 1 }}
    />
  )
}

function MoveButton({ icon, onPress }: { icon: 'chevron-up' | 'chevron-down'; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      layout={{ width: BUTTON_WIDTH, height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={icon} size={20} color={onPress ? colors.ink : colors.inkFaint} />
    </Pressable>
  )
}

function ReorderRow({ title, onUp, onDown }: { title: string; onUp?: () => void; onDown?: () => void }) {
  return (
    <View style={{ background: colors.paper }}>
      <View layout={{ height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center' }}>
        <MoveButton icon="chevron-up" onPress={onUp} />
        <MoveButton icon="chevron-down" onPress={onDown} />
        <View layout={{ flex: 1, height: ROW_HEIGHT, justifyContent: 'center', paddingRight: spacing.md }}>
          <Text variant="cardTitle" numberOfLines={1}>
            {title}
          </Text>
        </View>
      </View>
      <Divider />
    </View>
  )
}
