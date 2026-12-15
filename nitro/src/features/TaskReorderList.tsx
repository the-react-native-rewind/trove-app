// Ported from ../src/components/TaskReorderList.tsx.
//
// The Expo list was dragged: react-native-draggable-flatlist, with a handle on
// each row. NitroUI has no such component, so the rows sit in the kit's
// DragList (src/ui/DragList.tsx), which drags a row by its handle. A drop
// commits what it did in the Expo app: the rank between the row's new
// neighbours, through the same `onCommitRank`.
//
// Changed props:
// - `contentContainerStyle` is `contentPadding`.
// - `refreshControl` is `refreshing` and `onRefresh`. NitroUI's List cells
//   cannot be dragged, so this list is the kit's Scroll, whose pull to
//   refresh is iOS only.
// - `onScrollOffsetChange` is `onScroll`.
//
// The list does not scroll while a row is held (see DragList), so a row moves
// as far as the screen shows in one drag.

import { View, type EdgeInsets } from 'nitro-ui-renderer'
import type { ReactElement } from 'react'

import { rankAfterDrop } from '@/lib/rank'
import type { TaskWithRefs } from '@/lib/types'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Divider } from '@/ui/Divider'
import { DragList, type DragHandle, type ReorderEvent } from '@/ui/DragList'
import { Icon } from '@/ui/Icon'
import { Scroll, type ScrollViewProps } from '@/ui/Scroll'
import { Text } from '@/ui/Text'

const ROW_HEIGHT = 44
const HANDLE_WIDTH = 48

/**
 * Compact reorder list. The same tasks, in the same order, as the normal
 * list — title and a drag handle only. A drop writes one fractional rank.
 */
export function TaskReorderList({
  tasks,
  canDragTask,
  onCommitRank,
  contentPadding,
  ListEmptyComponent,
  refreshing,
  onRefresh,
  onScroll,
  refreshOffset,
}: {
  tasks: TaskWithRefs[]
  canDragTask: (task: TaskWithRefs) => boolean
  onCommitRank: (id: string, rank: string) => void
  contentPadding?: Partial<EdgeInsets>
  ListEmptyComponent?: ReactElement | null
  refreshing?: boolean
  onRefresh?: () => void
  onScroll?: ScrollViewProps['onScroll']
  /** Moves the refresh spinner down, below a header drawn over the list. */
  refreshOffset?: number
}) {
  const colors = useColors()
  function onReorder({ data, from, to }: ReorderEvent<TaskWithRefs>) {
    if (from === to) return
    const dropped = data[to]
    if (!dropped || !canDragTask(dropped)) return
    const nextRank = rankAfterDrop(data[to - 1]?.rank, data[to + 1]?.rank)
    if (nextRank === dropped.rank) return
    onCommitRank(dropped.id, nextRank)
  }

  return (
    <Scroll
      refreshing={refreshing}
      onRefresh={onRefresh}
      refreshTint={colors.brand}
      refreshOffset={refreshOffset}
      onScroll={onScroll}
      // Its padding clears the status bar.
      contentInsetAdjustmentBehavior="never"
      contentLayout={{
        paddingTop: contentPadding?.top,
        paddingBottom: contentPadding?.bottom,
        paddingLeft: contentPadding?.left,
        paddingRight: contentPadding?.right,
      }}
    >
      {/* The kit's EmptyState stretches to fill its parent; scrolling content has no height to fill. */}
      {tasks.length === 0 && ListEmptyComponent ? <View layout={{ minHeight: 240 }}>{ListEmptyComponent}</View> : null}
      <DragList
        items={tasks}
        keyOf={(task) => task.id}
        canDrag={canDragTask}
        renderRow={(task, handle) => <ReorderRow title={task.title} handle={handle} />}
        onReorder={onReorder}
      />
    </Scroll>
  )
}

function ReorderRow({ title, handle }: { title: string; handle: DragHandle | undefined }) {
  const colors = useColors()
  return (
    <View style={{ background: colors.paper }}>
      <View layout={{ height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.lg }}>
        <View layout={{ flex: 1, height: ROW_HEIGHT, justifyContent: 'center' }}>
          <Text variant="cardTitle" numberOfLines={1}>
            {title}
          </Text>
        </View>
        {/* The whole right end of the row drags it, not just the icon. */}
        <View
          {...handle}
          layout={{ width: HANDLE_WIDTH, height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="reorder-three" size={22} color={handle ? colors.inkSoft : colors.inkFaint} />
        </View>
      </View>
      <Divider />
    </View>
  )
}
