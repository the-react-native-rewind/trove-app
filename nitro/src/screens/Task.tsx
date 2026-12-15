// Ported from ../src/app/task/[id]/index.tsx.
//
// Changed for NitroUI:
// - Notes are drawn by the block-level MarkdownNotes: inline bold, italic and
//   code show as plain text, and only a link on its own line can be opened.
// - Accessibility labels are dropped: NitroUI 0.2.1 has none.
// - Sub-steps sit under the notes, as in the Expo task page.

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useTaskAttachments } from '@/data/attachments'
import { useRoster } from '@/data/members'
import { useSpaces } from '@/data/spaces'
import { useHandoffTask, useMoveTask, useTask, useUpdateTask } from '@/data/tasks'
import { CirclePicker } from '@/features/form'
import { MarkdownNotes } from '@/features/MarkdownNotes'
import { AgentLogSection, HandoffSheet, TaskHandoffBlock } from '@/features/TaskHandoff'
import { SubstepsSection } from '@/features/Substeps'
import { TaskMedia } from '@/features/TaskMedia'
import { fullBleedMediaCorners, TaskMediaStrip } from '@/features/TaskMediaStrip'
import { nextTaskStatus } from '@/lib/board'
import { confirmDialog } from '@/lib/dialog'
import { formatDueDate, isOverdue } from '@/lib/format'
import { canHandOff } from '@/lib/handoff'
import { nextRecurrenceDate, repeatRuleFromTask, repeatScheduleCopy } from '@/lib/recurrence'
import { canManage, canWrite, STATUSES, type TaskStatus } from '@/lib/types'
import { useNav, useParams } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { radii, spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Avatar } from '@/ui/Avatar'
import { Button } from '@/ui/Button'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon } from '@/ui/Icon'
import { SpaceTag } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Spinner } from '@/ui/Spinner'
import { StackScreen } from '@/ui/StackScreen'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

const metaItem = { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 } as const

export function Task() {
  const colors = useColors()
  const { id } = useParams<'Task'>()
  const nav = useNav()
  const { userId } = useAuth()
  const { data: task, isLoading } = useTask(id)
  const { data: roster = [] } = useRoster(task?.space_id ?? 'all')
  const handoffTask = useHandoffTask()
  const [handingOff, setHandingOff] = useState(false)
  const [moving, setMoving] = useState(false)
  const { data: spaces = [] } = useSpaces()
  const { data: media = [] } = useTaskAttachments(id ?? '')
  const updateStatus = useUpdateTask()

  if (isLoading) {
    return (
      <StackScreen title="Task">
        <View layout={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <Spinner color={colors.brand} />
        </View>
      </StackScreen>
    )
  }

  if (!task) {
    return (
      <StackScreen title="Task">
        <Text variant="body" color={colors.inkSoft}>
          This task is no longer here. It may have been deleted.
        </Text>
      </StackScreen>
    )
  }

  const role = spaces.find((space) => space.id === task.space_id)?.role
  const writable = canWrite(role)
  const others = roster.filter((member) => member.user_id !== userId && member.profile)
  const offerHandoff = canHandOff({
    callerId: userId,
    writable,
    status: task.status,
    assigneeIds: task.assignees.map((person) => person.id),
    otherMemberCount: others.length,
  })
  const destinations = spaces.filter((space) => space.id !== task.space_id)
  const statusLabel = STATUSES.find((status) => status.key === (task.status as TaskStatus))?.label ?? task.status
  const due = formatDueDate(task.due_date)
  const overdue = task.status !== 'done' && isOverdue(task.due_date)
  const repeatRule = repeatRuleFromTask(task)
  const repeatCopy = repeatScheduleCopy(
    repeatRule,
    task.due_date ? formatDueDate(nextRecurrenceDate(task.due_date, repeatRule)) : null,
    task.due_date != null,
  )
  const statusLocked = !writable || updateStatus.isPending
  const moveLocked = !writable || destinations.length === 0

  return (
    <StackScreen
      title="Task"
      footer={writable ? <Button label="Edit task" onPress={() => nav.replace('TaskEdit', { id })} /> : undefined}
    >
      {media.length > 0 ? (
        <View
          layout={{ marginHorizontal: -spacing.lg, marginTop: -spacing.lg, overflow: 'hidden' }}
          style={fullBleedMediaCorners}
        >
          <TaskMediaStrip items={media} maxHeight={260} />
        </View>
      ) : null}

      {task.space ? (
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <SpaceTag name={task.space.name} color={task.space.color} />
        </View>
      ) : null}

      <Text variant="screenTitle">{task.title}</Text>

      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg }}>
        {due ? (
          <View layout={metaItem}>
            <Icon name="calendar-outline" size={14} color={overdue ? colors.priorityHigh : colors.inkFaint} />
            <Text variant="meta" color={overdue ? colors.priorityHigh : colors.inkSoft}>
              {due}
            </Text>
          </View>
        ) : null}
        {repeatCopy ? (
          <View layout={metaItem}>
            <Icon name="repeat" size={14} color={colors.inkFaint} />
            <Text variant="meta" color={colors.inkSoft}>
              {repeatCopy}
            </Text>
          </View>
        ) : null}
        {task.assignees.map((person) => (
          <View key={person.id} layout={metaItem}>
            <Avatar name={person.display_name} uri={person.avatar_url} size={22} />
            <Text variant="meta" color={colors.inkSoft}>
              {person.display_name ?? 'Member'}
            </Text>
          </View>
        ))}
      </View>

      <TaskHandoffBlock taskId={task.id} userId={userId} fallback={task.latest_handoff} />

      <View layout={{ flexDirection: 'row', gap: spacing.sm }}>
        <Pressable
          onPress={() => {
            if (statusLocked) return
            const next = nextTaskStatus(task.status)
            updateStatus.mutate(
              { id: task.id, status: next },
              {
                onError: () =>
                  Toast.show({
                    type: 'error',
                    text1: 'Could not update that task',
                    text2: 'Please try again.',
                  }),
              },
            )
          }}
          disabled={statusLocked}
          layout={{
            flex: 1,
            minHeight: 48,
            borderWidth: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
          }}
          style={{
            cornerRadius: radii.button,
            borderColor: colors.hairline,
            background: colors.surfaceAlt,
            opacity: statusLocked ? 0.45 : 1,
          }}
        >
          {updateStatus.isPending ? (
            <Spinner color={colors.brandDeep} />
          ) : (
            <>
              <Icon name="ellipse" size={12} color={statusDot(colors, task.status)} />
              <Text variant="bodyMedium" numberOfLines={1}>
                {statusLabel}
              </Text>
            </>
          )}
        </Pressable>
        <Pressable
          onPress={() => setMoving(true)}
          disabled={moveLocked}
          layout={{ flex: 1, minHeight: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}
          style={{
            cornerRadius: radii.button,
            borderColor: colors.hairline,
            background: colors.surface,
            opacity: moveLocked ? 0.45 : 1,
          }}
        >
          <Text variant="bodyMedium">Move</Text>
        </Pressable>
      </View>

      {offerHandoff ? (
        <Button label="Hand off" variant="secondary" size="md" onPress={() => setHandingOff(true)} />
      ) : null}
      {handingOff ? (
        <HandoffSheet
          members={others.flatMap((member) =>
            member.profile
              ? [
                  {
                    id: member.user_id,
                    name: member.profile.display_name ?? 'Member',
                    avatarUrl: member.profile.avatar_url,
                  },
                ]
              : [],
          )}
          currentStatus={task.status}
          busy={handoffTask.isPending}
          onClose={() => setHandingOff(false)}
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
            setHandingOff(false)
          }}
        />
      ) : null}

      <MoveSheet visible={moving} taskId={task.id} destinations={destinations} onClose={() => setMoving(false)} />

      {task.description?.trim() ? (
        <MarkdownNotes markdown={task.description} />
      ) : (
        <Text variant="body" color={colors.inkFaint}>
          No notes yet.
        </Text>
      )}

      <SubstepsSection taskId={task.id} spaceId={task.space_id} writable={writable} />

      <AgentLogSection taskId={task.id} userId={userId} canModerate={canManage(role)} />

      <TaskMedia taskId={task.id} spaceId={task.space_id} canWrite={writable} />
    </StackScreen>
  )
}

function statusDot(colors: Palette, status: string) {
  if (status === 'in_progress') return colors.honey
  if (status === 'done') return colors.brand
  return colors.inkFaint
}

function MoveSheet({
  visible,
  taskId,
  destinations,
  onClose,
}: {
  visible: boolean
  taskId: string
  destinations: { id: string; name: string; color: string }[]
  onClose: () => void
}) {
  const colors = useColors()
  const move = useMoveTask()

  async function onChoose(circleId: string) {
    const circle = destinations.find((item) => item.id === circleId)
    if (!circle) return
    const confirmed = await confirmDialog({
      title: `Move to ${circle.name}?`,
      message:
        'People who are not in that circle will be unassigned. Photos and videos stay in the current circle. The project is cleared.',
      confirmLabel: 'Move',
      cancelLabel: 'Cancel',
    })
    if (!confirmed) return
    try {
      const result = await move.mutateAsync({ taskId, targetSpaceId: circle.id })
      Toast.show({
        type: 'success',
        text1: `Moved to ${circle.name}`,
        text2: result.assignee_cleared ? 'People who are not in this circle were unassigned.' : undefined,
      })
      onClose()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.'
      Toast.show({ type: 'error', text1: 'Could not move', text2: message })
    }
  }

  return (
    <FadeSheet visible={visible} onClose={onClose} scroll>
      <SheetBottom
        layout={{ padding: spacing.lg, gap: spacing.md }}
        style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
      >
        <Text variant="sectionHeading">Move</Text>
        {destinations.length === 0 ? (
          <Text variant="body" color={colors.inkSoft}>
            This action is already in the only circle you belong to.
          </Text>
        ) : (
          <CirclePicker circles={destinations} value={null} onChange={(circleId) => void onChoose(circleId)} />
        )}
        {move.isPending ? (
          <View layout={{ alignItems: 'center' }}>
            <Spinner color={colors.brand} />
          </View>
        ) : null}
      </SheetBottom>
    </FadeSheet>
  )
}
