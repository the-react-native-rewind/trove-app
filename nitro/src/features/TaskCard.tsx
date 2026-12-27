// Ported from ../src/components/TaskCard.tsx.
//
// Changed for NitroUI:
// - Long-press delays are the kit's fixed 0.45 s, not 400 / 180 / 300 ms.
// - The two reorder carets share one bordered box with a divider between
//   them, because a border cannot be drawn on some sides only. They sit
//   beside Done, not the title, so the title always has the card's width.
// - Two rows under the text: what you act on (the day chip, who, reorder,
//   Done) and then the facts (project, due date, steps, repeats, age).
// - Holds on the controls inside the card are claimed here (see `claimHold`).
// - Accessibility labels are dropped: NitroUI 0.2.1 has none.
// - Sub-step progress ("2/5 steps") shows on the card when the action has any.
// - An open action shows how long it has gone without progress. Once it is
//   stuck (lib/stale.ts) the card warms day by day and asks for a next step,
//   or, when it already has open steps, to be put on a day.

import { View } from 'nitro-ui-renderer'

import type { Attachment } from '@/data/attachments'
import { SubstepProgress } from '@/features/Substeps'
import { HandoffNoteLine } from '@/features/TaskHandoff'
import { fullBleedMediaCorners, TaskMediaStrip } from '@/features/TaskMediaStrip'
import { dueBand, isDuePressing } from '@/lib/board'
import { formatDueDate, isOverdue } from '@/lib/format'
import { visibleHandoffNote } from '@/lib/handoff'
import { cachedPlainText } from '@/lib/markdown'
import { describeRepeat, repeatRuleFromTask } from '@/lib/recurrence'
import { daysOpen, isStuck, mixStops, openForLabel, stuckWarmth } from '@/lib/stale'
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
  /** Shown once the action is stuck: opens the sheet that adds its next step. */
  onAddNextStep?: () => void
  /**
   * Shown in place of "Add a next step" once a stuck action already has open
   * steps and is on no day: it needs a when, not another what.
   */
  onPlanStuck?: () => void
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
const CARET_WIDTH = 30
const CARET_HEIGHT = 26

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
  onAddNextStep,
  onPlanStuck,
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
  const notes = cachedPlainText(task.description ?? '')
  const handoffNote = visibleHandoffNote(task)
  const handoffName = task.latest_handoff?.from_name ?? 'Former member'
  const selecting = selection.active
  const selected = selecting && selection.isSelected(task.id)
  const showDone = Boolean(onComplete) && !done && !selecting
  const showCarets = Boolean(onMoveUp || onMoveDown)
  const showTodayChip = Boolean(onToggleToday) && !done
  const openFor = openForLabel(daysOpen(task))
  const stuck = isStuck(task)
  const warmth = stuckWarmth(task)
  const ageInk = stuck ? mixStops([colors.inkFaint, colors.dueSoonInk, colors.priorityHigh], warmth) : colors.inkFaint
  const hasOpenSteps = (task.substep_count ?? 0) > (task.substep_done_count ?? 0)
  const showPlanDay = stuck && hasOpenSteps && !onToday && Boolean(onPlanStuck) && !selecting
  const showNextStep = stuck && !hasOpenSteps && Boolean(onAddNextStep) && !selecting
  const stuckPrompt = showPlanDay
    ? { onPress: onPlanStuck, icon: 'calendar-outline' as const, label: 'Put it on a day' }
    : showNextStep
      ? { onPress: onAddNextStep, icon: 'footsteps-outline' as const, label: 'Add a next step' }
      : null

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
        : warmth > 0
          ? mixStops([colors.surface, colors.stuckWarmSurface, colors.stuckHotSurface], warmth)
          : colors.surface
  const border = selected
    ? colors.brand
    : overdue
      ? colors.overdueBorder
      : comingUp
        ? colors.dueSoonBorder
        : warmth > 0
          ? mixStops([colors.hairline, colors.stuckWarmBorder, colors.stuckHotBorder], warmth)
          : colors.hairline

  // The age moves into the next-step strip once that shows.
  const showAgeFact = Boolean(openFor) && stuckPrompt === null
  const hasActionRow = showTodayChip || task.assignees.length > 0 || showCarets || showDone
  const hasFacts =
    showAgeFact ||
    Boolean(due) ||
    Boolean(repeats) ||
    (task.substep_count ?? 0) > 0 ||
    showProgress ||
    Boolean(task.project)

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

        {hasActionRow ? (
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs }}>
            <View layout={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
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
            </View>
            {showCarets ? (
              <View
                layout={{ flexDirection: 'row', borderWidth: 1 }}
                style={{ borderColor: colors.hairline, cornerRadius: CARET_RADIUS }}
              >
                <Pressable
                  onPress={onMoveUp}
                  onLongPress={claimHold}
                  disabled={!onMoveUp}
                  layout={{ width: CARET_WIDTH, height: CARET_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
                  style={{ opacity: onMoveUp ? 1 : 0.4 }}
                >
                  <Icon name="chevron-up" size={15} color={onMoveUp ? colors.inkSoft : colors.inkFaint} />
                </Pressable>
                <Divider vertical />
                <Pressable
                  onPress={onMoveDown}
                  onLongPress={claimHold}
                  disabled={!onMoveDown}
                  layout={{ width: CARET_WIDTH, height: CARET_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
                  style={{ opacity: onMoveDown ? 1 : 0.4 }}
                >
                  <Icon name="chevron-down" size={15} color={onMoveDown ? colors.inkSoft : colors.inkFaint} />
                </Pressable>
              </View>
            ) : null}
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

        {hasFacts ? (
          <View layout={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.md, rowGap: 4 }}>
            {showProgress ? <InProgressTag reserveHeight={PROGRESS_TAG_HEIGHT} /> : null}
            {task.project ? (
              <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
                <Icon name="folder-outline" size={13} color={colors.inkFaint} />
                <Text variant="meta" color={colors.inkFaint} numberOfLines={1} layout={{ flexShrink: 1 }}>
                  {task.project.name}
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
            <SubstepProgress task={task} />
            {repeats ? (
              <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="repeat" size={13} color={colors.inkFaint} />
                <Text variant="meta" color={colors.inkFaint}>
                  Repeats
                </Text>
              </View>
            ) : null}
            {showAgeFact ? (
              <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="hourglass-outline" size={13} color={ageInk} />
                <Text variant="meta" color={ageInk}>
                  {openFor}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {stuckPrompt ? (
          <Pressable
            onPress={stuckPrompt.onPress}
            onLongPress={claimHold}
            layout={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              marginTop: spacing.xs,
            }}
            style={{ background: colors.surface, cornerRadius: radii.button }}
          >
            <Icon name={stuckPrompt.icon} size={16} color={ageInk} />
            <Text variant="bodyMedium" color={colors.ink} layout={{ flex: 1 }}>
              {stuckPrompt.label}
            </Text>
            {openFor ? (
              <Text variant="meta" color={ageInk}>
                {openFor}
              </Text>
            ) : null}
            <Icon name="chevron-forward" size={16} color={colors.inkFaint} />
          </Pressable>
        ) : null}
      </Pressable>
    </CompletePulse>
  )
}
