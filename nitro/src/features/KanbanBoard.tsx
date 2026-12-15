// Ported from ../src/components/KanbanBoard.tsx (the native file).
//
// Changed for NitroUI:
// - NitroUI's scroll view only scrolls vertically. The one thing that scrolls
//   sideways is the native List, so the board is a horizontal List of three
//   column cells, each with its own vertical scroll.
// - Cross-column moves used the card's swipe actions. They are now on the
//   card's hold sheet (see TaskRow).
//
// As in the Expo app, the home screen shows the board for My Actions on wide
// windows (iPad and Mac) only. Phones get the list.

import { List, ListDataSource, View, type ListRenderers } from 'nitro-ui-renderer'
import { useEffect, useMemo, useRef } from 'react'

import type { Attachment } from '@/data/attachments'
import { TaskRow } from '@/features/TaskRow'
import { groupByStatus, type KanbanProps, STATUSES } from '@/lib/board'
import type { TaskWithRefs } from '@/lib/types'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Scroll } from '@/ui/Scroll'
import { Text } from '@/ui/Text'

const COLUMN_WIDTH = 280
const COLUMN_GAP = spacing.xl

type Rows = {
  column: {
    label: string
    tasks: { task: TaskWithRefs; canWrite: boolean }[]
    showSpaceTag: boolean
    mediaByTaskId: Record<string, Attachment[]> | undefined
  }
}

/**
 * Native board (iPad and Mac): To do, In progress, and Done, side by side.
 * Cross-column moves use the card's hold sheet. The web build drags
 * cards between columns.
 */
export function KanbanBoard({
  tasks,
  showSpaceTag,
  onOpen,
  onMove,
  canWriteTask,
  mediaByTaskId,
}: KanbanProps & { mediaByTaskId?: Record<string, Attachment[]> }) {
  const colors = useColors()
  const latest = useRef({ onOpen, onMove })
  latest.current = { onOpen, onMove }

  const renderers = useMemo<ListRenderers<Rows>>(
    () => ({
      column: ({ item }) => {
        const column = item.data
        return (
          <View layout={{ width: COLUMN_WIDTH, flex: 1 }}>
            <View
              layout={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: spacing.sm,
                paddingVertical: spacing.sm,
              }}
            >
              <Text variant="label" color={colors.inkSoft}>
                {column.label}
              </Text>
              <Text variant="meta" color={colors.inkFaint}>
                {column.tasks.length}
              </Text>
            </View>
            <Scroll layout={{ flex: 1 }} contentLayout={{ gap: spacing.md, paddingBottom: spacing.md }}>
              {column.tasks.map(({ task, canWrite }) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  showSpaceTag={column.showSpaceTag}
                  canWrite={canWrite}
                  onOpen={() => latest.current.onOpen(task.id)}
                  onMove={(status) => latest.current.onMove(task.id, status)}
                  showProgressTag={false}
                  media={column.mediaByTaskId?.[task.id]}
                />
              ))}
            </Scroll>
          </View>
        )
      },
    }),
    [],
  )

  const byStatus = useMemo(() => groupByStatus(tasks), [tasks])
  // `canWriteTask` is usually a new function on every render. This changes
  // only when an answer does.
  const writable = tasks.map((task) => (canWriteTask(task.space_id) ? task.id : '')).join(',')
  const canWriteRef = useRef(canWriteTask)
  canWriteRef.current = canWriteTask

  const source = useMemo(() => new ListDataSource<Rows>(), [])
  useEffect(() => () => source.release(), [source])
  useEffect(() => {
    source.replaceData(
      STATUSES.map(({ key, label }) => ({
        type: 'column' as const,
        key,
        width: COLUMN_WIDTH + COLUMN_GAP,
        data: {
          label,
          tasks: byStatus[key].map((task) => ({ task, canWrite: canWriteRef.current(task.space_id) })),
          showSpaceTag,
          mediaByTaskId,
        },
      })),
    )
  }, [source, byStatus, writable, showSpaceTag, mediaByTaskId])

  return (
    <List
      dataSource={source}
      renderers={renderers}
      horizontal
      estimatedItemSize={COLUMN_WIDTH + COLUMN_GAP}
      contentPadding={{ left: spacing.xl, top: spacing.sm, bottom: spacing.xl }}
      showsHorizontalScrollIndicator={false}
      layout={{ flex: 1 }}
    />
  )
}
