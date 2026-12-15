// Ported from ../src/app/mine/completed.tsx.
//
// Changed for NitroUI:
// - The list is a native List (recycled cells, pull-to-refresh) under the
//   kit's Header, rather than rows in a scroll view. The loading, error and
//   empty states are rows of the same list, so they can be pulled to refresh
//   as before.
// - Rows have no swipe. Reopen is on the row's hold sheet (see TaskRow), and
//   the empty-state copy says "Hold" where it said "Swipe".

import {
  ListDataSource,
  List,
  useSafeAreaInsets,
  View,
  type ListRenderers,
} from 'nitro-ui-renderer'
import { useEffect, useMemo, useRef } from 'react'

import { useTaskMediaForTasks, type Attachment } from '@/data/attachments'
import { useSpaces } from '@/data/spaces'
import { useMoveTaskStatus, useTasks } from '@/data/tasks'
import { TaskRow } from '@/features/TaskRow'
import { MINE_VIEW_ID } from '@/lib/mine'
import { canWrite, type TaskStatus, type TaskWithRefs } from '@/lib/types'
import { useNav } from '@/nav/navigation'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { EmptyState } from '@/ui/EmptyState'
import { Header } from '@/ui/Header'
import { Screen } from '@/ui/Screen'
import { Spinner } from '@/ui/Spinner'

type Rows = {
  task: { task: TaskWithRefs; canWrite: boolean; media: Attachment[] | undefined }
  notice: 'loading' | 'error' | 'empty'
}

export function MineCompleted() {
  const colors = useColors()
  const nav = useNav()
  const insets = useSafeAreaInsets()
  // No `= []` defaults: a new array on every render would rebuild the list each time.
  const { data: spaces } = useSpaces()
  const { data: tasks, isLoading, isError, refetch, isRefetching } = useTasks(MINE_VIEW_ID)
  const moveStatus = useMoveTaskStatus()

  // Most recently completed first (updated_at is the completion for a done task).
  const done = useMemo(
    () =>
      (tasks ?? []).filter((task) => task.status === 'done').sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [tasks],
  )
  const media = useTaskMediaForTasks(done.map((task) => task.id))
  const mediaByTask = media.data

  // The renderers below are created once, so they reach these through a ref.
  const open = (id: string) => nav.push('Task', { id })
  const move = (id: string, status: TaskStatus) => moveStatus.mutate({ id, status })
  const actions = useRef({ open, move })
  actions.current = { open, move }

  const renderers = useMemo<ListRenderers<Rows>>(
    () => ({
      task: ({ item }) => (
        <View layout={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          <TaskRow
            task={item.data.task}
            showSpaceTag
            canWrite={item.data.canWrite}
            canSelect={false}
            onOpen={() => actions.current.open(item.data.task.id)}
            onMove={(next) => actions.current.move(item.data.task.id, next)}
            media={item.data.media}
          />
        </View>
      ),
      notice: ({ item }) =>
        item.data === 'loading' ? (
          <View layout={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
            <Spinner color={colors.brand} />
          </View>
        ) : item.data === 'error' ? (
          <EmptyState icon="cloud-offline-outline" title="Could not load actions" body="Go back and try again." />
        ) : (
          <EmptyState
            icon="checkmark-circle-outline"
            title="Nothing completed yet"
            body="Actions you finish, in any circle, collect here. Hold one to reopen it."
          />
        ),
    }),
    [],
  )

  const source = useMemo(
    () =>
      new ListDataSource<Rows>({
        isContentEqualByType: {
          task: (before, after) =>
            before.data.task === after.data.task &&
            before.data.canWrite === after.data.canWrite &&
            before.data.media === after.data.media,
          notice: (before, after) => before.data === after.data,
        },
      }),
    [],
  )
  useEffect(() => () => source.release(), [source])
  useEffect(() => {
    if (isLoading || isError || done.length === 0) {
      const notice = isLoading ? 'loading' : isError ? 'error' : 'empty'
      source.replaceData([{ type: 'notice' as const, key: notice, data: notice }])
      return
    }
    source.replaceData(
      done.map((task) => ({
        type: 'task' as const,
        key: task.id,
        data: {
          task,
          canWrite: canWrite(spaces?.find((space) => space.id === task.space_id)?.role),
          media: mediaByTask?.[task.id],
        },
      })),
    )
  }, [source, done, spaces, mediaByTask, isLoading, isError])

  return (
    <Screen edges={[]}>
      <Header title="Completed actions" />
      <List
        dataSource={source}
        renderers={renderers}
        estimatedItemSize={96}
        contentPadding={{ top: spacing.lg, bottom: spacing.xxl + insets.bottom }}
        refreshControl={{ refreshing: isRefetching, onRefresh: () => void refetch(), tintColor: colors.brand }}
        showsVerticalScrollIndicator={false}
        layout={{ flex: 1 }}
      />
    </Screen>
  )
}
