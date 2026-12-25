// Ported from ../src/components/TaskCard.tsx.
//
// Changed for NitroUI:
// - Long-press delays are the kit's fixed 0.45 s, not 400 / 180 / 300 ms.
// - The two reorder carets share one bordered box with a divider between
//   them, because a border cannot be drawn on some sides only.
// - Holds on the controls inside the card are claimed here (see `claimHold`).
// - Accessibility labels are dropped: NitroUI 0.2.1 has none.
// - Sub-step progress ("2/5 steps") shows on the card when the action has any.

import { View } from 'nitro-ui-renderer'

import type { Attachment } from '@/data/attachments'
import { SubstepProgress } from '@/features/Substeps'
import { HandoffNoteLine } from '@/features/TaskHandoff'
import { fullBleedMediaCorners, TaskMediaStrip } from '@/features/TaskMediaStrip'
import { dueBand, isDuePressing } from '@/lib/board'
import { formatDueDate, isOverdue } from '@/lib/format'
import { visibleHandoffNote } from '@/lib/handoff'
import { plainTextFromMarkdown } from '@/lib/markdown'
import { describeRepeat, repeatRuleFromTask } from '@/lib/recurrence'
import type { TaskWithRefs } from '@/lib/types'
import { useSelection } from '@/providers/SelectionProvider'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { AvatarStack } from '@/ui/Avatar'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { InProgressTag, SpaceTag } from '@/ui/Indicators'
import { CompletePulse } from '@/ui/CompletePulse'
import { Pressable } from '@/ui/Pressable'
import { cardShadow } from '@/ui/shadows'
import { Text } from '@/ui/Text'

type TaskCardProps = {
  task: TaskWithRefs
  showSpaceTag?: boolean
  /** The signed-in person can change this task. Long-press selects it. */
  selectable?: boolean
  /**
   * Show the In progress pill. Narrow lists do. A status column already
   * says it, so the board hides the pill.
   */
  showProgressTag?: boolean
  onPress?: () => void
  onLongPress?: () => void
  media?: Attachment[]
  /** Shows a Done button on the right of an open action. */
  onComplete?: () => void
  /** The action is on a day's plan, so the chip reads as selected. */
  onToday?: boolean
  /** Chip text when it is planned on another day, for example Tomorrow. Defaults to Today. */
  todayLabel?: string
  /** Hold the chip to pick which day the action goes on. */
  onScheduleToday?: () => void
  /** Tap the Today chip to add the action to today, or pull it back off. */
  onToggleToday?: () => void
  /** Nudge the action one place up its list. Omitted when it is already top. */
  onMoveUp?: () => void
  /** Nudge the action one place down its list. Omitted when it is already bottom. */
  onMoveDown?: () => void
}

// A hold, like a tap, reaches every pressable under the finger: NitroUI's
// recognizers do not stop at the innermost view, and the kit's Pressable only
// settles taps. The controls inside the card claim their holds here, and the
// card waits a moment before acting on its own, so holding the Today chip
// does not also select the card.
const HOLD_SETTLE_MS = 40
const HOLD_CLAIM_WINDOW_MS = 250
let innerHoldAt = 0

function claimHold() {
  innerHoldAt = Date.now()
}

function unlessClaimed(run: () => void) {
  setTimeout(() => {
    if (Date.now() - innerHoldAt > HOLD_CLAIM_WINDOW_MS) run()
  }, HOLD_SETTLE_MS)
}

const PROGRESS_TAG_HEIGHT = 9
const CARET_RADIUS = 8

export function TaskCard({
  task,
  showSpaceTag,
  selectable = false,
  showProgressTag = true,
  onPress,
  onLongPress,
  media,
  onComplete,
  onToday = false,
  todayLabel = 'Today',
  onToggleToday,
  onScheduleToday,
  onMoveUp,
  onMoveDown,
}: TaskCardProps) {
  const colors = useColors()
  const selection = useSelection()
  const due = formatDueDate(task.due_date)
  const overdue = task.status !== 'done' && isOverdue(task.due_date)
  // Due today or inside the next few days: worth marking, but not as a miss.
  const band = dueBand(task)
  const comingUp = isDuePressing(band) && !overdue
  const dueInk = overdue ? colors.priorityHigh : comingUp ? colors.dueSoonInk : colors.inkFaint
  const done = task.status === 'done'
  const inProgress = task.status === 'in_progress'
  const showTag = Boolean(showSpaceTag && task.space)
  const showProgress = showProgressTag && inProgress
  const repeats = describeRepeat(repeatRuleFromTask(task))
  const notes = plainTextFromMarkdown(task.description ?? '')
  const handoffNote = visibleHandoffNote(task)
  const handoffName = task.latest_handoff?.from_name ?? 'Former member'
  const selecting = selection.active
  const selected = selecting && selection.isSelected(task.id)
  const showDone = Boolean(onComplete) && !done && !selecting
  const showCarets = Boolean(onMoveUp || onMoveDown)
  const showTodayChip = Boolean(onToggleToday) && !done

  function handlePress() {
    if (selecting) {
      if (selectable) selection.toggle(task.id)
      return
    }
    onPress?.()
  }

  function handleLongPress() {
    unlessClaimed(() => {
      if (selectable && selecting) {
        selection.toggle(task.id)
        return
      }
      if (selectable) {
        selection.enter(task.id)
        return
      }
      onLongPress?.()
    })
  }

  const surface = selected
    ? colors.brandSoft
    : overdue
      ? colors.overdueSurface
      : comingUp
        ? colors.dueSoonSurface
        : colors.surface
  const border = selected
    ? colors.brand
    : overdue
      ? colors.overdueBorder
      : comingUp
        ? colors.dueSoonBorder
        : colors.hairline

  const hasMeta =
    Boolean(due) ||
    task.assignees.length > 0 ||
    Boolean(repeats) ||
    (task.substep_count ?? 0) > 0 ||
    showProgress ||
    Boolean(task.project) ||
    showTodayChip ||
    showDone

  return (
    <CompletePulse
      active={done}
      layout={{ borderWidth: 1 }}
      style={{ background: surface, borderColor: border, cornerRadius: radii.card, boxShadow: cardShadow }}
    >
      {media && media.length > 0 ? (
        <View layout={{ overflow: 'hidden' }} style={fullBleedMediaCorners}>
          <TaskMediaStrip items={media} />
        </View>
      ) : null}
      <Pressable
        onPress={handlePress}
        onLongPress={handleLongPress}
        layout={{ padding: spacing.lg, gap: spacing.sm }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
          {selecting && selectable ? (
            <View
              layout={{
                width: 22,
                height: 22,
                marginTop: 1,
                borderWidth: 1.5,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              style={{
                cornerRadius: 11,
                borderColor: selected ? colors.brand : colors.inkFaint,
                background: selected ? colors.brand : colors.surface,
              }}
            >
              {selected ? <Icon name="checkmark" size={14} color={colors.onBrand} /> : null}
            </View>
          ) : null}
          <Text
            variant="cardTitle"
            color={done ? colors.inkFaint : colors.ink}
            numberOfLines={3}
            layout={{ flex: 1 }}
          >
            {task.title}
          </Text>
          {showCarets ? (
            <View
              layout={{ alignSelf: 'center', width: 34, borderWidth: 1 }}
              style={{ borderColor: colors.hairline, cornerRadius: CARET_RADIUS }}
            >
              <Pressable
                onPress={onMoveUp}
                onLongPress={claimHold}
                disabled={!onMoveUp}
                layout={{ height: 21, alignItems: 'center', justifyContent: 'center' }}
                style={{ opacity: onMoveUp ? 1 : 0.4 }}
              >
                <Icon name="chevron-up" size={15} color={onMoveUp ? colors.inkSoft : colors.inkFaint} />
              </Pressable>
              <Divider />
              <Pressable
                onPress={onMoveDown}
                onLongPress={claimHold}
                disabled={!onMoveDown}
                layout={{ height: 21, alignItems: 'center', justifyContent: 'center' }}
                style={{ opacity: onMoveDown ? 1 : 0.4 }}
              >
                <Icon name="chevron-down" size={15} color={onMoveDown ? colors.inkSoft : colors.inkFaint} />
              </Pressable>
            </View>
          ) : null}
        </View>

        {showTag && task.space ? (
          <View
            layout={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing.sm,
            }}
          >
            <SpaceTag name={task.space.name} color={task.space.color} />
          </View>
        ) : null}

        {notes ? (
          <Text variant="meta" color={colors.inkSoft} numberOfLines={handoffNote ? 1 : 2}>
            {notes}
          </Text>
        ) : null}
        {handoffNote ? (
          <HandoffNoteLine
            name={handoffName}
            avatarUrl={task.latest_handoff?.from_avatar_url}
            note={handoffNote}
            accent={task.space?.color}
          />
        ) : null}

        {hasMeta ? (
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs }}>
            {/* Chips wrap onto a second line rather than push the Done button off the card. */}
            <View
              layout={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}
            >
              {showTodayChip ? (
                <Pressable
                  onPress={onToggleToday}
                  onLongPress={() => {
                    claimHold()
                    onScheduleToday?.()
                  }}
                  layout={{ paddingHorizontal: spacing.md, paddingVertical: 4, borderWidth: 1 }}
                  style={{
                    cornerRadius: radii.pill,
                    borderColor: onToday ? colors.brand : colors.hairline,
                    background: onToday ? colors.brand : colors.surface,
                  }}
                >
                  <Text variant="meta" color={onToday ? colors.onBrand : colors.inkSoft}>
                    {todayLabel}
                  </Text>
                </Pressable>
              ) : null}
              {task.assignees.length > 0 ? (
                <AvatarStack people={task.assignees} size={26} ringColor={surface} />
              ) : null}
              {task.project ? (
                <View
                  layout={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    flexShrink: 1,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 2,
                  }}
                  style={{ cornerRadius: radii.pill, background: colors.surfaceAlt }}
                >
                  <Icon name="folder-outline" size={12} color={colors.inkSoft} />
                  <Text variant="meta" color={colors.inkSoft} numberOfLines={1} layout={{ flexShrink: 1 }}>
                    {task.project.name}
                  </Text>
                </View>
              ) : null}
              {showProgress ? <InProgressTag reserveHeight={PROGRESS_TAG_HEIGHT} /> : null}
              <SubstepProgress task={task} />
              {repeats ? (
                <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name="repeat" size={13} color={colors.inkFaint} />
                  <Text variant="meta" color={colors.inkFaint}>
                    Repeats
                  </Text>
                </View>
              ) : null}
              {due ? (
                <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name={comingUp ? 'alarm-outline' : 'calendar-outline'} size={13} color={dueInk} />
                  <Text variant="meta" color={dueInk}>
                    {due}
                  </Text>
                </View>
              ) : null}
            </View>
            {showDone ? (
              <Pressable
                onPress={onComplete}
                onLongPress={claimHold}
                layout={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 4,
                }}
                style={{ cornerRadius: radii.pill, background: colors.brandSoft }}
              >
                <Icon name="checkmark" size={14} color={colors.brandDeep} />
                <Text variant="meta" color={colors.brandDeep}>
                  Done
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Pressable>
    </CompletePulse>
  )
}
