// Ported from ../src/components/TaskRow.tsx.
//
// The Expo row wrapped its card in a swipeable that revealed the status moves
// (In progress / Done, To do / Done, or Reopen). NitroUI has no swipe actions,
// and a pan recognizer inside a scroll view steals the scroll on Android, so
// the swipe is gone.
//
// The same moves are now on the hold: holding a row you can change opens a
// small sheet with the buttons the swipe revealed, calling the same `onMove`.
// Holding used to start selection straight away; selection is now the sheet's
// last button, "Select". Where the list can be reordered it also has Move up
// and Move down, the same as the arrows on the card. While selection is active a hold still toggles the
// row, as before.
//
// `canSelect` is new. Screens with no SelectionProvider (the completed lists,
// a project) pass false so the sheet does not offer a button that does nothing.

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import type { Attachment } from '@/data/attachments'
import { NextStepSheet } from '@/features/NextStepSheet'
import { TaskCard } from '@/features/TaskCard'
import { hapticLight } from '@/lib/haptics'
import type { TaskStatus, TaskWithRefs } from '@/lib/types'
import { useSelection } from '@/providers/SelectionProvider'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Text } from '@/ui/Text'

const NEXT_ACTIONS: Record<TaskStatus, { label: string; status: TaskStatus; done?: boolean }[]> = {
  todo: [
    { label: 'In progress', status: 'in_progress' },
    { label: 'Done', status: 'done', done: true },
  ],
  in_progress: [
    { label: 'To do', status: 'todo' },
    { label: 'Done', status: 'done', done: true },
  ],
  done: [{ label: 'Reopen', status: 'todo' }],
}

export function TaskRow({
  task,
  showSpaceTag,
  canWrite,
  onOpen,
  onMove,
  media,
  showProgressTag = true,
  onComplete,
  onToday,
  todayLabel,
  onToggleToday,
  onScheduleToday,
  onPlanStuck,
  onMoveUp,
  onMoveDown,
  canSelect = true,
}: {
  task: TaskWithRefs
  showSpaceTag?: boolean
  canWrite: boolean
  onOpen: () => void
  onMove: (status: TaskStatus) => void
  media?: Attachment[]
  showProgressTag?: boolean
  onComplete?: () => void
  onToday?: boolean
  todayLabel?: string
  onToggleToday?: () => void
  onScheduleToday?: () => void
  /** Opens the day picker with why a stuck action needs a day. */
  onPlanStuck?: () => void
  onMoveUp?: () => void
  onMoveDown?: () => void
  /** Offer Select in the hold sheet. Pass false where no SelectionProvider is mounted. */
  canSelect?: boolean
}) {
  const colors = useColors()
  const selection = useSelection()
  const actions = NEXT_ACTIONS[task.status as TaskStatus] ?? NEXT_ACTIONS.todo
  // In a native List this component belongs to a recycled cell, so the open
  // sheet is remembered by task: a cell handed another task shows it closed.
  const [menuFor, setMenuFor] = useState<string | null>(null)
  if (menuFor !== null && menuFor !== task.id) setMenuFor(null)
  const menuOpen = menuFor === task.id && canWrite && !selection.active
  // Binding a row runs on the UI thread, so the sheets are built on first open
  // and kept after, so they can slide away when closed.
  const [menuMountedFor, setMenuMountedFor] = useState<string | null>(null)
  if (menuOpen && menuMountedFor !== task.id) setMenuMountedFor(task.id)
  const [nextStepFor, setNextStepFor] = useState<string | null>(null)
  if (nextStepFor !== null && nextStepFor !== task.id) setNextStepFor(null)
  const [nextStepMountedFor, setNextStepMountedFor] = useState<string | null>(null)
  if (nextStepFor === task.id && nextStepMountedFor !== task.id) setNextStepMountedFor(task.id)

  function closeMenu() {
    setMenuFor(null)
  }

  return (
    <View layout={{ marginBottom: spacing.md }}>
      <TaskCard
        task={task}
        showSpaceTag={showSpaceTag}
        // Outside selection the hold opens the sheet below. Inside it the
        // card toggles itself, on a tap or a hold.
        selectable={canWrite && selection.active}
        showProgressTag={showProgressTag}
        onPress={onOpen}
        onLongPress={
          canWrite
            ? () => {
                hapticLight()
                setMenuFor(task.id)
              }
            : undefined
        }
        media={media}
        onComplete={onComplete}
        onToday={onToday}
        todayLabel={todayLabel}
        onToggleToday={onToggleToday}
        onScheduleToday={onScheduleToday}
        onPlanStuck={canWrite ? onPlanStuck : undefined}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        onAddNextStep={
          canWrite
            ? () => {
                hapticLight()
                setNextStepFor(task.id)
              }
            : undefined
        }
      />
      {canWrite && nextStepMountedFor === task.id ? (
        <NextStepSheet task={task} visible={nextStepFor === task.id} onClose={() => setNextStepFor(null)} />
      ) : null}
      {menuMountedFor === task.id ? (
        <FadeSheet visible={menuOpen} onClose={closeMenu}>
          <SheetBottom
            layout={{ padding: spacing.lg, gap: spacing.md }}
            style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
          >
            <Text variant="sectionHeading" numberOfLines={2}>
              {task.title}
            </Text>
            {actions.map((action) => (
              <Button
                key={action.status + action.label}
                label={action.label}
                variant={action.done ? 'primary' : 'secondary'}
                size="md"
                haptic="none"
                onPress={() => {
                  closeMenu()
                  onMove(action.status)
                }}
              />
            ))}
            {onMoveUp || onMoveDown ? (
              <View layout={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button
                  label="Move up"
                  variant="secondary"
                  size="md"
                  disabled={!onMoveUp}
                  layout={{ flex: 1 }}
                  onPress={() => {
                    closeMenu()
                    onMoveUp?.()
                  }}
                />
                <Button
                  label="Move down"
                  variant="secondary"
                  size="md"
                  disabled={!onMoveDown}
                  layout={{ flex: 1 }}
                  onPress={() => {
                    closeMenu()
                    onMoveDown?.()
                  }}
                />
              </View>
            ) : null}
            {canSelect ? (
              <Button
                label="Select"
                variant="ghost"
                size="md"
                onPress={() => {
                  closeMenu()
                  selection.enter(task.id)
                }}
              />
          ) : null}
        </SheetBottom>
      </FadeSheet>
      ) : null}
    </View>
  )
}
