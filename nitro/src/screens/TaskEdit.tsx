// Ported from src/app/task/[id]/edit.tsx.
//
// Changed: NitroUI inputs report no end of editing, so the title and notes
// are saved by the typing debounce and again when the sheet goes away, not
// also when a field loses focus. The notes field has the kit's fixed
// multiline height.

import { View } from 'nitro-ui-renderer'
import { useEffect, useRef, useState } from 'react'

import { useRoster } from '@/data/members'
import { useSpaces } from '@/data/spaces'
import { useDeleteTask, useHandoffTask, useTask, useUpdateTask } from '@/data/tasks'
import { AssigneePicker, DueDatePicker, OptionChips, RepeatPicker } from '@/features/form'
import { HandoffSheet } from '@/features/TaskHandoff'
import { TaskMedia } from '@/features/TaskMedia'
import { alertDialog, confirmDialog } from '@/lib/dialog'
import { canWrite, STATUSES, type TaskStatus } from '@/lib/types'
import { useNav, useParams } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { SpaceTag } from '@/ui/Indicators'
import { Sheet } from '@/ui/Sheet'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'
import { Toast } from '@/ui/toast'

/** Debounce for title/notes autosave — long enough to avoid a write per keystroke. */
const AUTOSAVE_MS = 600

export function TaskEdit() {
  const colors = useColors()
  const { id } = useParams<'TaskEdit'>()
  const nav = useNav()
  const { data: task, isLoading } = useTask(id)
  const { data: spaces = [] } = useSpaces()
  const { userId } = useAuth()
  const updateTask = useUpdateTask()
  const deleteTask = useDeleteTask()
  const handoffTask = useHandoffTask()
  const { data: roster = [] } = useRoster(task?.space_id ?? 'all')
  const [handoffTo, setHandoffTo] = useState<{ id: string; name: string; avatarUrl: string | null } | null>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  // Refs let the debounced autosave and the on-exit flush read the freshest
  // values without recreating timers or capturing stale closures.
  const inputRef = useRef({ title: '', description: '' })
  const savedRef = useRef({ title: '', description: null as string | null })
  const taskIdRef = useRef<string | undefined>(undefined)
  const [loadedId, setLoadedId] = useState<string | undefined>(undefined)
  if (task && task.id !== loadedId) {
    setLoadedId(task.id)
    setTitle(task.title)
    setDescription(task.description ?? '')
  }

  useEffect(() => {
    inputRef.current = { title, description }
    taskIdRef.current = task?.id
  }, [title, description, task?.id])

  // Track the latest server value so autosave only fires on genuine changes.
  useEffect(() => {
    if (!task) return
    savedRef.current = { title: task.title, description: task.description ?? null }
  }, [task])

  // Persist title/notes if (and only if) they differ from what's on the server.
  // Reads from refs so it's safe to call from a debounce timer or on unmount.
  function flush() {
    const tid = taskIdRef.current
    if (!tid) return
    const nextTitle = inputRef.current.title.trim()
    if (nextTitle && nextTitle !== savedRef.current.title) {
      savedRef.current.title = nextTitle
      updateTask.mutate({ id: tid, title: nextTitle })
    }
    const nextDescription = inputRef.current.description.trim() || null
    if (nextDescription !== savedRef.current.description) {
      savedRef.current.description = nextDescription
      updateTask.mutate({ id: tid, description: inputRef.current.description })
    }
  }

  // Autosave shortly after the user stops typing.
  useEffect(() => {
    if (!task) return
    const handle = setTimeout(flush, AUTOSAVE_MS)
    return () => clearTimeout(handle)
  }, [title, description]) // eslint-disable-line react-hooks/exhaustive-deps

  // Catch the last edit when leaving the screen (e.g. swipe-to-dismiss the sheet).
  useEffect(() => () => flush(), []) // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) {
    return (
      <Sheet title="Edit task">
        <View layout={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <Spinner color={colors.brand} />
        </View>
      </Sheet>
    )
  }

  if (!task) {
    return (
      <Sheet title="Edit task">
        <Text variant="body" color={colors.inkSoft}>
          This task is no longer here. It may have been deleted.
        </Text>
      </Sheet>
    )
  }

  const writable = canWrite(spaces.find((s) => s.id === task.space_id)?.role)

  function patch(input: Parameters<typeof updateTask.mutate>[0]) {
    updateTask.mutate(input)
  }

  async function confirmDelete() {
    if (!task) return
    const taskId = task.id
    const ok = await confirmDialog({
      title: 'Delete task',
      message: 'This removes the task for everyone in the circle.',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteTask.mutateAsync(taskId)
      // Close the edit + view screens back to the board in one step.
      nav.popToTop()
      Toast.show({ type: 'success', text1: 'Task deleted', text2: task.title })
    } catch {
      alertDialog('Could not delete', 'Something went wrong. Please try again.')
    }
  }

  if (!writable) {
    return (
      <Sheet title="Edit task">
        <Text variant="body" color={colors.inkSoft}>
          You can view this circle but not change its tasks.
        </Text>
      </Sheet>
    )
  }

  const saveState = updateTask.isPending
    ? 'saving'
    : updateTask.isError
      ? 'error'
      : updateTask.isSuccess
        ? 'saved'
        : 'idle'

  return (
    <Sheet
      title="Edit task"
      footer={<Button label="Delete task" variant="danger" onPress={() => void confirmDelete()} />}
    >
      <View
        layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 22 }}
      >
        {task.space ? <SpaceTag name={task.space.name} color={task.space.color} /> : <View />}
        {saveState !== 'idle' ? (
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            {saveState === 'saving' ? <Spinner size={14} color={colors.inkFaint} /> : null}
            <Text variant="meta" color={saveState === 'error' ? colors.priorityHigh : colors.inkFaint}>
              {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? "Couldn't save" : 'Saved'}
            </Text>
          </View>
        ) : null}
      </View>

      <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Task title" />
      <TextField
        label="Notes"
        value={description}
        onChangeText={setDescription}
        placeholder="Optional details"
        multiline
      />
      <OptionChips
        label="Status"
        options={STATUSES.map((s) => ({ value: s.key, label: s.label }))}
        value={task.status as TaskStatus}
        onChange={(status) => patch({ id: task.id, status })}
      />
      <AssigneePicker
        spaceId={task.space_id}
        value={task.assignees.map((person) => person.id)}
        onChange={(assignee_ids) => patch({ id: task.id, assignee_ids })}
        handoff={{
          callerId: userId,
          taskStatus: task.status,
          onHandoff: (toId, name, avatarUrl) => setHandoffTo({ id: toId, name, avatarUrl }),
        }}
      />
      {handoffTo ? (
        <HandoffSheet
          members={[handoffTo]}
          currentStatus={task.status}
          busy={handoffTask.isPending}
          onClose={() => setHandoffTo(null)}
          onSubmit={async (input) => {
            const me = roster.find((member) => member.user_id === userId)?.profile
            await handoffTask.mutateAsync({
              taskId: task.id,
              callerId: userId ?? '',
              toUserId: input.toUserId,
              toName: input.toName,
              toAvatarUrl: input.toAvatarUrl,
              fromName: me?.display_name ?? null,
              fromAvatarUrl: me?.avatar_url ?? null,
              status: input.status,
              note: input.note,
            })
            setHandoffTo(null)
          }}
        />
      ) : null}
      <DueDatePicker value={task.due_date} onChange={(due_date) => patch({ id: task.id, due_date })} />
      <RepeatPicker
        task={task}
        finished={task.status === 'done'}
        onChange={(rule) =>
          patch({
            id: task.id,
            repeat_unit: rule.unit,
            repeat_interval: rule.interval,
            repeat_weekday: rule.weekday,
          })
        }
      />
      <TaskMedia taskId={task.id} spaceId={task.space_id} canWrite />
    </Sheet>
  )
}
