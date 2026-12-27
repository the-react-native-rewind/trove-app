// Ported from src/components/TodayView.tsx. The header, the line row, the
// sheet pieces live in ./today.
//
// Changed for NitroUI:
// - The drawer is opened through the `onOpenDrawer` prop instead of
//   `useNavigation().openDrawer()`.
// - Reordering. The open lines sit in the kit's DragList (src/ui/DragList.tsx)
//   and are dragged by their handle, as in the Expo app. A drop runs the old
//   `onDragEnd` (`reorder`) with the list as it now reads. The list does not
//   scroll while a line is held: a scroll view cannot be scrolled from
//   JavaScript. Only unticked lines have a handle: ticked lines read in the order they
//   were ticked whatever their rank, so dragging one never moved it.
// - Swipe actions. There are none. Edit is a tap on the line; moving a day
//   back or forward, Drop and Remove are in the menu a long press opens.
// - The list is a Scroll with one row per line. A day is short (the free plan
//   caps it), and NitroUI's List could not hold the inline add rows.
// - Pull to refresh is iOS only (Modules/ViewTraits). The "couldn't load"
//   state also gets a Try again button that runs what the pull runs.
// - Sideways flicks step the day from the header only. On the list a pan
//   recognizer would compete with scrolling; the chevrons do the same job.
// - Rows rise in, the date title enters letter by letter and the progress
//   line's fill slides to its length, with the Expo app's timings. They are
//   kit animations (src/ui/FadeIn.tsx, src/ui/GrowBar.tsx) in ./today.
//
// The Planner ("build your best day"), on the one-list model agreed for Trove:
// - One list for the day. Morning and Evening routines sit at its edges under
//   folding headers; everything else is the day's own run of lines. There is
//   no "Today's 3" or "Rest of the day" section.
// - Any linked action on the day can start a focus session, from its hold
//   menu. Its circles show under it once it has been focused on. Quick notes
//   stay simple tick-off lines.
// - "Today" turns over at the day-end hour (Account, 4am by default), not at
//   midnight, and the hold menu moves a line on to tomorrow.
// - A linked action with sub-steps shows its progress and up to five steps
//   under it, tickable in place. Once all are ticked it asks whether the
//   action is done.
// - Calendar meetings sit inline as quiet time anchors. Actions drag above or
//   below them; meetings stay in time order.
// - Each of Morning, the day and Evening is its own DragList, so a drag stays
//   inside its section.
// - There is no floating + any more. The add row under the day offers actions
//   you already have as you type, so you pull one in or write a new line where
//   you are. There is no "Suggested from Mine" section any more: the add row
//   is where you pull in an action you already have.
//
// Dropped: everything web-only (hover menu, right-click menu, the focused row
// and its Delete key); the layout
// animation that carried a ticked row to the done run (it moves at once);
// the lifted row's shadow, which later rows would draw over; accessibility
// props.

import {
  useKeyboardInset,
  useSafeAreaInsets,
  View,
} from 'nitro-ui-renderer'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { FREE_TODAY_ITEMS, usePro } from '@/data/pro'
import { useProfile } from '@/data/profile'
import { useSpaces } from '@/data/spaces'
import {
  forceTodayFresh,
  useAddTodayRoutine,
  useAddTodayTask,
  useAddTodayText,
  useCheckTodayItem,
  useConvertTodayItem,
  useDeleteTodayItem,
  useDismissTodayItem,
  useMoveTodayItem,
  useMoveTodayItemToDay,
  useScheduleTaskOnDay,
  useOpenTaskChoices,
  usePlaceTodayRoutine,
  useRenameTodayItem,
  useRestoreTodayItem,
  useSetRoutineSection,
  useSetTodayRepeat,
  useSkipTodayRoutine,
  useTodayList,
  useTomorrowPlan,
  useUpdateTodayRoutine,
  useYesterdayList,
} from '@/data/today'
import { useFocusSession } from '@/hooks/useFocusSession'
import { useIsWide } from '@/hooks/useIsWide'
import { refreshEverything } from '@/data/autoRefresh'
import { usePlannerCalendar } from '@/hooks/usePlannerCalendar'
import { useFoldOverrides } from '@/hooks/usePlannerDeviceState'
import { track } from '@/lib/analytics'
import { celebrate } from '@/lib/celebrate'
import { playActionSpark, playConfetti } from '@/lib/celebration'
import { alertDialog, confirmDialog } from '@/lib/dialog'
import {
  dayIsCleared,
  daySummary,
  earnedMedals,
  routineSectionComplete,
} from '@/lib/medals'
import {
  hasCelebratedDay,
  hasRoutineMedal,
  markDayCelebrated,
  markRoutineMedal,
} from '@/lib/medalStore'
import { formatDayLabel } from '@/lib/format'
import { hapticLight, hapticMedium, hapticSuccess } from '@/lib/haptics'
import { breakBannerText, breakSuggestion, canFocus, circleRow, cleanFocusMinutes, showsCircles } from '@/lib/focus'
import { useMomentumChime } from '@/lib/momentumSound'
import {
  interleaveOpenDay,
  linesInDayOrder,
  meetingRowLabel,
  placementFromDayOrder,
} from '@/lib/calendar'
import {
  buildPlannerRows,
  defaultRepeatSection,
  foldState,
  linesTowardCap,
  plannedLines,
  type PlannerRow,
} from '@/lib/planner'
import { rankAfterDrop } from '@/lib/rank'
import {
  EVERY_DAY,
  WEEKDAY_PICKER_ORDER,
  WEEKDAYS,
  canMakeTodayAction,
  canRescheduleTodayLine,
  checkedFirst,
  dayMatches,
  daysFromWeekdays,
  isRepeatMask,
  localToday,
  momentumCount,
  repeatLabel,
  shiftDay,
  todayLineTitle,
  weekdayIndex,
  withLinePatch,
  type PlannerSection,
  type TodayLine,
} from '@/lib/today'
import { canWrite } from '@/lib/types'
import { useNav } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { radii, resolveAccent, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { DragList, type DragHandle } from '@/ui/DragList'
import { EmptyState } from '@/ui/EmptyState'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'
import { showUndoToast, Toast } from '@/ui/toast'

import { CollapsingScreenHeader, useCollapsingHeader } from './CollapsingHeader'
import { InboxSection } from './InboxSection'
import { InlineAddRow } from './InlineAddRow'
import { PickActionSheet } from './planner/PickActionSheet'
import { PlannerSubsteps } from './planner/PlannerSubsteps'
import { AddSubstepSheet } from './AddSubstepSheet'
import { ScheduleDaySheet } from './ScheduleDaySheet'
import { BreakBanner, CalendarPromptRow, EmptyDayAddRow, FocusRow, MeetingAnchorRow, SectionHeaderRow } from './planner/PlannerRows'
import { DayCompleteCelebration } from './today/DayCompleteCelebration'
import { DayHeader, DayProgress, useDayPan } from './today/DayHeader'
import { DayMedalStrip } from './today/DayMedalStrip'
import {
  choiceLayout,
  CircleBadge,
  RepeatPicker,
  SheetAction,
  SheetInput,
  type RepeatChoice,
} from './today/parts'
import { TodayLineRow } from './today/TodayLineRow'

const EMPTY_TODAY_LINES: TodayLine[] = []

const MAX_FUTURE = 10 // how many days ahead you can plan
const MAX_PAST = 365 // generous backward bound; empty days just read empty

// Room under the last row.
const LIST_BOTTOM_PAD = 48
// How many of your open actions the add row offers as you type.
const ADD_MATCHES = 4

type DayScope = 'yesterday' | 'today' | 'tomorrow'

/** Which sheet is showing. */
type SheetMode = 'menu' | 'edit' | 'repeat' | 'tick' | 'action'

/** Where an open add row is: between ticked and open lines, the end of the day, or a routine section. */
type AddAt = 'between' | 'end' | PlannerSection

/** A row moved from one place in the list to another, as a drag reported it. */
type Reorder = { data: TodayLine[]; from: number; to: number }

/** Map a day offset to the data-layer scope: past reads like yesterday, future like tomorrow. */
function scopeForOffset(offset: number): DayScope {
  if (offset < 0) return 'yesterday'
  if (offset > 0) return 'tomorrow'
  return 'today'
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Something went wrong. Try again.'
}

function quietError(title: string, error: unknown) {
  Toast.show({ type: 'error', text1: title, text2: messageOf(error) })
}

export function TodayView({ onOpenDrawer }: { onOpenDrawer?: () => void }) {
  const colors = useColors()
  const nav = useNav()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()
  const isWide = useIsWide()
  const collapse = useCollapsingHeader(insets.top, 64)
  const today = localToday()
  const tomorrow = shiftDay(today, 1)
  const [dayOffset, setDayOffset] = useState(0)
  const activeDay = shiftDay(today, dayOffset)
  const viewingToday = dayOffset === 0
  const viewingPast = dayOffset < 0
  const viewingFuture = dayOffset > 0
  const dayLabel =
    dayOffset === 0
      ? 'Today'
      : dayOffset === -1
        ? 'Yesterday'
        : dayOffset === 1
          ? 'Tomorrow'
          : formatDayLabel(activeDay)
  const [sheet, setSheet] = useState<SheetMode | null>(null)
  const [menuLine, setMenuLine] = useState<TodayLine | null>(null)
  const [editLine, setEditLine] = useState<TodayLine | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [repeatLine, setRepeatLine] = useState<TodayLine | null>(null)
  const afterClose = useRef<(() => void) | null>(null)
  const [heldSheet, setHeldSheet] = useState<SheetMode | null>(null)
  if (sheet && sheet !== heldSheet) setHeldSheet(sheet)
  const shown = sheet ?? heldSheet
  const [repeatChoice, setRepeatChoice] = useState<RepeatChoice>('every')
  const [customDays, setCustomDays] = useState<number[]>([1, 2, 3, 4, 5])
  const [tickLine, setTickLine] = useState<TodayLine | null>(null)
  const [dayCompleteOpen, setDayCompleteOpen] = useState(false)
  const medalWatch = useRef<{
    day: string
    cleared: boolean
    morning: boolean
    evening: boolean
  } | null>(null)
  const [actionLine, setActionLine] = useState<TodayLine | null>(null)
  const [substepFor, setSubstepFor] = useState<{ id: string; spaceId: string; title: string } | null>(null)
  const [pickingDayFor, setPickingDayFor] = useState<TodayLine | null>(null)
  // Which add row is open, if any. Held here so it survives the row it sits
  // under changing as lines are ticked and added.
  const [addingAt, setAddingAt] = useState<AddAt | null>(null)
  const [pickingAction, setPickingAction] = useState(false)
  // What is typed in the open add row, for matching actions you already have.
  const [addDraft, setAddDraft] = useState('')
  const [addClear, setAddClear] = useState(0)
  const [repeatSection, setRepeatSection] = useState<PlannerSection>('morning')
  // The last line written at the +, so the next one goes under it, not above.
  const seamAnchor = useRef<string | null>(null)
  const todayQuery = useTodayList(today)
  const pastQuery = useYesterdayList(viewingPast ? activeDay : '')
  const futureQuery = useTomorrowPlan(viewingFuture ? activeDay : '')
  const { data: spaces = [] } = useSpaces()
  const activeQuery = viewingPast ? pastQuery : viewingFuture ? futureQuery : todayQuery
  const lines = activeQuery.data ?? EMPTY_TODAY_LINES
  const [refreshing, setRefreshing] = useState(false)
  const addText = useAddTodayText(activeDay)
  const addTask = useAddTodayTask(activeDay)
  const { isPro } = usePro()
  const { userId } = useAuth()
  const { data: profile } = useProfile()
  const addRoutine = useAddTodayRoutine(activeDay)
  const setRoutineSection = useSetRoutineSection()
  const fold = useFoldOverrides(userId, activeDay)

  // Free Trove holds a capped number of things on a day. Adding past it opens
  // the Pro sheet and leaves the item unadded. Returns true when the cap bites.
  // Routines do not count.
  function todayFull(): boolean {
    if (isPro || linesTowardCap(lines) < FREE_TODAY_ITEMS) return false
    const body = `Free Trove holds ${FREE_TODAY_ITEMS} things on a day. Keep going — as many as you like — with Trove Pro.`
    nav.push('ProSheet', { title: 'A full day', body })
    return true
  }
  const check = useCheckTodayItem()
  const move = useMoveTodayItem()
  const moveDay = useMoveTodayItemToDay()
  const scheduleDay = useScheduleTaskOnDay()
  const placeRoutine = usePlaceTodayRoutine()
  const updateRoutine = useUpdateTodayRoutine()
  const rename = useRenameTodayItem()
  const setRepeat = useSetTodayRepeat()
  const remove = useDeleteTodayItem()
  const dismiss = useDismissTodayItem()
  const restore = useRestoreTodayItem()
  const skipRoutine = useSkipTodayRoutine()
  const convertLine = useConvertTodayItem()
  const searching = (addingAt === 'between' || addingAt === 'end') && addDraft.trim().length >= 2
  const taskChoices = useOpenTaskChoices(addDraft.trim(), searching)
  const chime = useMomentumChime()

  const takenTaskIds = new Set(lines.flatMap((line) => (line.taskId ? [line.taskId] : [])))
  const matches = searching
    ? (taskChoices.data ?? []).filter((choice) => !takenTaskIds.has(choice.id)).slice(0, ADD_MATCHES)
    : []

  const focus = useFocusSession({
    day: activeDay,
    isToday: viewingToday,
    enabled: !viewingFuture,
    lines,
    onChime: () => chime.play(momentumCount(lines, today)),
  })
  const folded = foldState({
    now: new Date(),
    day: activeDay,
    today,
    lines,
    focusStarted: focus.focusStartedToday,
    eveningStartsAt: profile?.evening_starts_at,
    override: fold.overrides,
  })
  const planned = plannedLines(lines).length
  const plannerRows = useMemo(
    () =>
      buildPlannerRows({
        lines,
        folded: { morning: folded.morning, evening: folded.evening },
        // Keeps the Morning header, with its +, even before there are morning routines.
        morningGhost: true,
      }),
    [lines, folded.morning, folded.evening],
  )
  const writableCircles = spaces.filter((space) => canWrite(space.role))
  const doneCount = useMemo(() => lines.filter((line) => line.checkedAt !== null).length, [lines])

  useEffect(() => {
    if (!viewingToday || activeQuery.data === undefined) return
    const cleared = dayIsCleared(lines, today)
    const morning = routineSectionComplete(lines, today, 'morning')
    const evening = routineSectionComplete(lines, today, 'evening')
    const previous = medalWatch.current
    if (previous === null || previous.day !== today) {
      medalWatch.current = { day: today, cleared, morning, evening }
      return
    }
    const justCleared = cleared && !previous.cleared
    const justMorning = morning && !previous.morning
    const justEvening = evening && !previous.evening
    medalWatch.current = { day: today, cleared, morning, evening }

    if (justCleared && !hasCelebratedDay(today)) {
      markDayCelebrated(today)
      if (morning) markRoutineMedal(today, 'morning')
      if (evening) markRoutineMedal(today, 'evening')
      playConfetti()
      hapticSuccess()
      setDayCompleteOpen(true)
      return
    }
    if (justMorning && !hasRoutineMedal(today, 'morning')) {
      markRoutineMedal(today, 'morning')
      playActionSpark()
      hapticSuccess()
    }
    if (justEvening && !hasRoutineMedal(today, 'evening')) {
      markRoutineMedal(today, 'evening')
      playActionSpark()
      hapticSuccess()
    }
  }, [lines, viewingToday, today, activeQuery.data])
  // The day's own run, top to bottom: ticked lines lead in the order they were
  // ticked, then everything still open. Routines sit in their sections.
  const dayLines = useMemo(
    () =>
      plannerRows.flatMap((row) => (row.kind === 'line' && row.zone === 'day' ? [row.line] : [])),
    [plannerRows],
  )
  const ordered = useMemo(() => checkedFirst(dayLines), [dayLines])
  const dayDone = ordered.filter((line) => line.checkedAt !== null).length
  // The row the ticked run ends on, when there are open lines under it. A +
  // rides below it so you can write something without leaving the spot.
  const betweenIndex = dayDone > 0 && dayDone < ordered.length ? dayDone - 1 : -1
  const stepDay = useCallback((delta: number) => {
    setDayOffset((current) => {
      const next = Math.min(MAX_FUTURE, Math.max(-MAX_PAST, current + delta))
      if (next !== current) hapticLight()
      return next
    })
  }, [])
  const goToToday = useCallback(() => {
    setDayOffset((current) => {
      if (current !== 0) hapticLight()
      return 0
    })
  }, [])
  const headerPan = useDayPan(stepDay)

  /** Written straight into the day from one of the inline rows. */
  function addLine(text: string, rank?: string) {
    if (todayFull()) return
    hapticMedium()
    addText.mutate({ text, rank }, { onError: (error) => quietError('Couldn’t add that line', error) })
  }

  /**
   * A rank that lands a line written at the + directly under it — at the head
   * of the open run, not the foot of the day.
   *
   * Writing several in a row anchors each one under the last, so a burst keeps
   * the order it was typed in instead of stacking up backwards.
   */
  function rankAtSeam(): string | undefined {
    const firstOpen = ordered[dayDone]
    if (!firstOpen) return undefined
    const anchor = seamAnchor.current
    const anchoredAt = anchor === null ? -1 : ordered.findIndex((line) => line.rank === anchor)
    const rank =
      anchoredAt >= 0 ? rankAfterDrop(anchor, ordered[anchoredAt + 1]?.rank) : rankAfterDrop(null, firstOpen.rank)
    seamAnchor.current = rank
    return rank
  }

  /** An action you already have, pulled in from the add row where you are typing. */
  function pickTask(choice: { id: string; title: string; spaceName: string; spaceColor: string }, rank?: string) {
    setAddDraft('')
    setAddClear((count) => count + 1)
    if (todayFull()) return
    hapticMedium()
    addTask.mutate(
      {
        taskId: choice.id,
        title: choice.title,
        spaceName: choice.spaceName,
        spaceColor: choice.spaceColor,
        rank,
      },
      { onError: (error) => quietError('Couldn’t add that action', error) },
    )
  }

  /** A new routine, typed into the Morning or Evening section. */
  function addRoutineLine(section: PlannerSection, text: string) {
    hapticMedium()
    addRoutine.mutate(
      { text, section },
      {
        onSuccess: () => track('routine_created', { section, source: 'planner', days: 'every' }),
        onError: (error) => quietError('Couldn’t add that routine', error),
      },
    )
  }

  /** The section's +: opens the section if it is folded, then the add row in it. */
  function openRoutineAdd(section: PlannerSection, isFolded: boolean) {
    hapticLight()
    if (isFolded) fold.setOverride(section, 'open')
    setAddingAt(section)
  }

  function toggleFold(section: PlannerSection, isFolded: boolean) {
    hapticLight()
    fold.setOverride(section, isFolded ? 'open' : 'folded')
    track('planner_section_toggled', { section, to: isFolded ? 'open' : 'folded' })
  }

  function countAfter(line: TodayLine, checked: boolean): number {
    const checkedAt = checked ? new Date().toISOString() : null
    return momentumCount(withLinePatch(lines, line.id, { checkedAt }), today)
  }

  function onToggle(line: TodayLine) {
    if (viewingFuture) return
    if (line.checkedAt) {
      hapticLight()
      if (viewingToday) chime.setStep(countAfter(line, false))
      check.mutate(
        { id: line.id, checked: false },
        {
          onError: (error) => {
            if (viewingToday) chime.setStep(momentumCount(lines, today))
            quietError('Couldn’t update that line', error)
          },
        },
      )
      return
    }
    if (line.taskId) {
      hapticLight()
      setTickLine(line)
      setSheet('tick')
      return
    }
    if (viewingToday) {
      chime.play(countAfter(line, true))
    }
    hapticSuccess()
    check.mutate(
      { id: line.id, checked: true },
      {
        onError: (error) => {
          if (viewingToday) chime.setStep(momentumCount(lines, today))
          quietError('Couldn’t update that line', error)
        },
      },
    )
  }

  function chooseTick(mode: 'today' | 'done') {
    if (tickLine) finishLine(tickLine, mode)
  }

  /** Ticks a linked line: done for today, or the whole action done. */
  function finishLine(line: TodayLine, mode: 'today' | 'done') {
    const taskId = line.taskId
    if (!taskId) return
    closeSheet()
    const taskStatus = mode === 'done' ? 'done' : 'in_progress'
    if (mode === 'done') void focus.abandonFor(taskId)
    if (viewingToday) {
      chime.play(countAfter(line, true))
    }
    hapticSuccess()
    // Completing an action is a win — plain lines (no taskId) never reach here.
    celebrate()
    check.mutate(
      { id: line.id, checked: true, taskId, taskStatus },
      {
        onError: (error) => {
          if (viewingToday) chime.setStep(momentumCount(lines, today))
          quietError('Couldn’t update that action', error)
        },
      },
    )
  }

  /** What the drag's `onDragEnd` did: `data` is the list with the row already in its new place. */
  function reorder({ data, from, to }: Reorder) {
    if (from === to) return
    const dropped = data[to]
    if (!dropped) return
    const nextRank = rankAfterDrop(data[to - 1]?.rank, data[to + 1]?.rank)
    if (nextRank === dropped.rank) return
    // The mutation writes the whole day back to the cache, not just this section.
    const next = lines.map((line) => (line.id === dropped.id ? { ...line, rank: nextRank } : line))
    const scope = scopeForOffset(dayOffset)
    const onError = (error: unknown) => quietError('Couldn’t reorder that line', error)
    if (dropped.virtual && dropped.routineId) {
      updateRoutine.mutate({ id: dropped.routineId, rank: nextRank, day: activeDay, scope, lines: next }, { onError })
      return
    }
    move.mutate({ id: dropped.id, rank: nextRank, day: activeDay, scope, lines: next }, { onError })
  }

  function openRepeat(line: TodayLine) {
    const days = line.routineActive ? line.repeatDays : null
    if (days === EVERY_DAY) setRepeatChoice('every')
    else if (days === WEEKDAYS) setRepeatChoice('weekdays')
    else if (days) {
      setRepeatChoice('custom')
      setCustomDays(WEEKDAY_PICKER_ORDER.filter((index) => (days & (1 << index)) !== 0))
    } else {
      setRepeatChoice('every')
      const todayIndex = weekdayIndex(line.day)
      setCustomDays(todayIndex === null ? [1, 2, 3, 4, 5] : [todayIndex])
    }
    setRepeatSection(line.section ?? defaultRepeatSection(new Date()))
    setRepeatLine(line)
    setSheet('repeat')
  }

  function closeSheet(then?: () => void) {
    afterClose.current = then ?? null
    setSheet(null)
  }

  function openEditor(line: TodayLine) {
    if (line.taskId) {
      const id = line.taskId
      if (sheet) {
        closeSheet(() => nav.push('Task', { id }))
        return
      }
      nav.push('Task', { id })
      return
    }
    setEditDraft(line.text ?? '')
    setEditLine(line)
    setSheet('edit')
  }

  function repeatMask(): number {
    if (repeatChoice === 'every') return EVERY_DAY
    if (repeatChoice === 'weekdays') return WEEKDAYS
    return daysFromWeekdays(customDays)
  }

  function saveRepeat() {
    if (!repeatLine) return
    const days = repeatMask()
    if (!isRepeatMask(days)) {
      alertDialog('Pick at least one day')
      return
    }
    const line = repeatLine
    closeSheet()
    const pending =
      line.virtual && line.routineId
        ? updateRoutine.mutateAsync({ id: line.routineId, days })
        : setRepeat.mutateAsync({ id: line.id, days, section: line.routineActive ? undefined : repeatSection })
    void pending.catch((error) => quietError('Couldn’t save that repeat', error))
  }

  async function deleteRoutine(line: TodayLine) {
    if (!line.routineId || !line.routineActive) return
    closeSheet()
    const ok = await confirmDialog({
      title: 'Delete this routine?',
      message: 'It leaves this day and will not come back on later days.',
      confirmLabel: 'Delete routine',
      destructive: true,
    })
    if (!ok) return
    const routineId = line.routineId
    try {
      await updateRoutine.mutateAsync({ id: routineId, active: false })
      if (!line.virtual) await dismiss.mutateAsync(line.id)
    } catch (error) {
      quietError('Couldn’t delete that routine', error)
    }
  }

  function saveEdit() {
    if (!editLine) return
    const text = editDraft.replace(/\s+/g, ' ').trim()
    if (!text) return
    const line = editLine
    closeSheet()
    const pending =
      line.virtual && line.routineId
        ? updateRoutine.mutateAsync({ id: line.routineId, text })
        : rename.mutateAsync({ id: line.id, text })
    void pending.catch((error) => quietError('Couldn’t save that line', error))
  }

  function removeFromDay(line: TodayLine) {
    closeSheet()
    if (line.checkedAt) return
    const label = line.day === today ? 'Off today' : 'Off that day'
    if (line.virtual && line.routineId) {
      const routineId = line.routineId
      skipRoutine.mutate(
        { routineId, day: line.day },
        {
          onSuccess: (id) => {
            if (!id) return
            showUndoToast(label, () => {
              restore.mutate(
                { ...line, id, virtual: undefined },
                { onError: (error) => quietError('Couldn’t undo that', error) },
              )
            })
          },
          onError: (error) => quietError('Couldn’t take that off the day', error),
        },
      )
      return
    }
    if (line.routineId) {
      dismiss.mutate(line.id, {
        onSuccess: () => {
          showUndoToast(label, () => {
            restore.mutate(line, { onError: (error) => quietError('Couldn’t undo that', error) })
          })
        },
        onError: (error) => quietError('Couldn’t take that off the day', error),
      })
      return
    }
    void confirmDialog({
      title: 'Delete this line?',
      confirmLabel: 'Delete',
      destructive: true,
    }).then((ok) => {
      if (!ok) return
      void remove.mutateAsync(line.id).catch((error) => quietError('Couldn’t delete that line', error))
    })
  }

  function routineAlreadyToday(line: TodayLine): boolean {
    if (!line.routineId) return false
    return (todayQuery.data ?? []).some((item) => item.routineId === line.routineId)
  }

  function moveLine(line: TodayLine) {
    closeSheet()
    const pending = viewingFuture
      ? line.virtual && line.routineId
        ? placeRoutine.mutateAsync(line.routineId)
        : moveDay.mutateAsync({ id: line.id, day: today })
      : moveDay.mutateAsync({ id: line.id, day: viewingPast ? today : tomorrow })
    void pending.catch((error) => quietError('Couldn’t move that line', error))
  }

  function dropLine(line: TodayLine) {
    closeSheet()
    if (!canRescheduleTodayLine(line)) return
    dismiss.mutate(line.id, {
      onSuccess: () => {
        showUndoToast(viewingPast ? 'Dropped' : 'Off today', () => {
          restore.mutate(line, { onError: (error) => quietError('Couldn’t undo that', error) })
        })
      },
      onError: (error) => quietError('Couldn’t take that off today', error),
    })
  }

  function openMakeAction(line: TodayLine) {
    if (!canMakeTodayAction(line)) return
    setActionLine(line)
    hapticLight()
    setSheet('action')
  }

  function chooseCircle(space: { id: string; name: string; color: string }) {
    const line = actionLine
    if (!line) return
    const title = (line.text ?? '').replace(/\s+/g, ' ').trim()
    closeSheet()
    convertLine.mutate(
      { id: line.id, spaceId: space.id, spaceName: space.name, spaceColor: space.color, title },
      { onError: (error) => quietError('Couldn’t make that an action', error) },
    )
  }

  /** One tap away: today's lines go to tomorrow, any other day's come to today. */
  const moveTarget = dayOffset === 0 ? tomorrow : today
  const yesterday = shiftDay(today, -1)

  const dropLabel = Math.abs(dayOffset) > 1 ? 'Drop from that day' : `Drop from ${dayLabel.toLowerCase()}`

  function relativeDayLabel(day: string): string {
    if (day === today) return 'Today'
    if (day === yesterday) return 'Yesterday'
    if (day === tomorrow) return 'Tomorrow'
    return formatDayLabel(day)
  }

  function moveToDay(line: TodayLine, day: string) {
    closeSheet()
    if (!canRescheduleTodayLine(line)) return
    hapticMedium()
    const from = line.day
    moveDay.mutate(
      { id: line.id, day },
      {
        onSuccess: () => {
          showUndoToast(`Moved to ${relativeDayLabel(day).toLowerCase()}`, () => {
            moveDay.mutate({ id: line.id, day: from }, { onError: (error) => quietError('Couldn’t undo that', error) })
          })
        },
        onError: (error) => quietError('Couldn’t move that line', error),
      },
    )
  }

  /** "Pick a day…": the next three days move the line; later ones schedule the action there. */
  function pickDay(day: string) {
    const line = pickingDayFor
    setPickingDayFor(null)
    const taskId = line?.taskId
    if (!line || !taskId || day === line.day) return
    if (day === yesterday || day === today || day === tomorrow) {
      moveToDay(line, day)
      return
    }
    hapticMedium()
    scheduleDay.mutate(
      { taskId, day, replaceItemId: line.id },
      {
        onSuccess: () => Toast.show({ type: 'success', text1: `Moved to ${formatDayLabel(day)}` }),
        onError: (error) => quietError('Couldn’t move that line', error),
      },
    )
  }

  function bringToToday(line: TodayLine) {
    closeSheet()
    hapticMedium()
    moveDay.mutate({ id: line.id, day: today }, { onError: (error) => quietError('Couldn’t move that line', error) })
  }

  /** What pulling the list down did in the Expo app. */
  function refreshDay() {
    setRefreshing(true)
    // Drop the optimistic-edit guard so the refresh returns server truth.
    forceTodayFresh()
    // Keep the spinner up briefly even when the refetch returns instantly.
    const minSpin = new Promise<void>((resolve) => setTimeout(() => resolve(), 900))
    void Promise.all([activeQuery.refetch(), minSpin]).finally(() => setRefreshing(false))
  }

  /** The header's refresh button: the day, and everything else on screen. */
  function refreshAll() {
    refreshDay()
    void refreshEverything({ force: true })
  }

  function openMenu(line: TodayLine) {
    hapticLight()
    setMenuLine(line)
    setSheet('menu')
  }

  /** The circles and the session control under a linked action. */
  function focusBelow(line: TodayLine) {
    if (viewingFuture || !canFocus(line)) return undefined
    const state = line.taskId ? (focus.byTask.get(line.taskId) ?? null) : null
    if (!showsCircles(line, state)) return undefined
    if (!viewingToday && !(state && (state.todayCount > 0 || state.runningId))) return undefined
    const running = Boolean(focus.running && focus.running.taskId === line.taskId)
    const row = circleRow(state, running)
    return (
      <FocusRow
        filled={row.filled}
        running={running}
        remainingMs={focus.remaining}
        lifetime={row.lifetime}
        canStart={viewingToday && line.checkedAt === null && canFocus(line)}
        onStart={() => {
          hapticMedium()
          void focus.startSession(line)
        }}
        onStop={() => void focus.stopSession()}
      />
    )
  }

  function renderLine(line: TodayLine, handle: DragHandle | undefined) {
    return (
      <TodayLineRow
        key={line.id}
        line={line}
        index={ordered.indexOf(line)}
        title={todayLineTitle(line)}
        checked={line.checkedAt !== null}
        canBringToday={viewingPast && canRescheduleTodayLine(line)}
        planningTomorrow={viewingFuture}
        handle={handle}
        onToggle={() => onToggle(line)}
        onOpen={() => openEditor(line)}
        onOpenMenu={() => openMenu(line)}
        onBringToday={() => bringToToday(line)}
        onMakeAction={() => openMakeAction(line)}
        below={belowLine(line)}
      />
    )
  }

  /** Focus circles, then the action's next sub-steps. */
  function belowLine(line: TodayLine) {
    const focusRow = focusBelow(line)
    const steps =
      line.taskId && line.checkedAt === null && !viewingPast ? (
        <PlannerSubsteps
          taskId={line.taskId}
          canTick={!viewingPast}
          onMore={() => openEditor(line)}
          onFinishAction={() => onToggle(line)}
        />
      ) : null
    if (!focusRow && !steps) return undefined
    return (
      <>
        {focusRow}
        {steps}
      </>
    )
  }

  /** One routine section's lines, dragged among themselves only. */
  function sectionList(sectionLines: TodayLine[]) {
    return (
      <DragList
        items={sectionLines}
        keyOf={(line) => line.id}
        canDrag={() => sectionLines.length > 1}
        renderRow={renderLine}
        onReorder={reorder}
      />
    )
  }

  function routineAddRow(section: PlannerSection) {
    if (addingAt !== section) return null
    return (
      <InlineAddRow
        key={`add-${section}`}
        placeholder={section === 'morning' ? 'Add to your morning' : 'Add to your evening'}
        label={section === 'morning' ? 'Add to your morning' : 'Add to your evening'}
        open
        onOpenChange={(next) => setAddingAt(next ? section : null)}
        onSubmit={(text) => addRoutineLine(section, text)}
      />
    )
  }

  /** Actions you already have that match what is being typed. Tap one to pull it in. */
  function matchRows(rank: () => string | undefined) {
    if (matches.length === 0) return null
    return (
      <View layout={{ paddingLeft: 52, paddingRight: spacing.md, paddingBottom: spacing.sm, gap: spacing.xs }}>
        {matches.map((choice) => (
          <Pressable
            key={choice.id}
            onPress={() => pickTask(choice, rank())}
            layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}
            style={{ background: colors.surfaceAlt, cornerRadius: radii.button }}
          >
            <Icon name="add-circle-outline" size={16} color={colors.brand} />
            <View layout={{ flex: 1, gap: 2 }}>
              <Text variant="bodyMedium" numberOfLines={1}>
                {choice.title}
              </Text>
              <CircleBadge name={choice.spaceName} color={choice.spaceColor} />
            </View>
          </Pressable>
        ))}
      </View>
    )
  }

  const morningHeader = plannerRows.find(
    (row): row is Extract<PlannerRow, { kind: 'header' }> => row.kind === 'header' && row.section === 'morning',
  )
  const eveningHeader = plannerRows.find(
    (row): row is Extract<PlannerRow, { kind: 'header' }> => row.kind === 'header' && row.section === 'evening',
  )
  const morningLines = plannerRows.flatMap((row) => (row.kind === 'line' && row.zone === 'morning' ? [row.line] : []))
  const eveningLines = plannerRows.flatMap((row) => (row.kind === 'line' && row.zone === 'evening' ? [row.line] : []))

  // Ticked lines lead and stay put. The + rides under the last of them as a
  // row of its own, and the open lines below it are the ones that drag.
  const doneLines = ordered.slice(0, dayDone)
  const openLines = ordered.slice(dayDone)
  const calendar = usePlannerCalendar(
    userId,
    activeDay,
    openLines.map((line) => line.id),
  )
  const dayItems = useMemo(
    () => interleaveOpenDay(openLines, calendar.meetings, calendar.placement, calendar.now),
    [openLines, calendar.meetings, calendar.placement, calendar.now],
  )
  const canReorder = openLines.length > 1 || (openLines.length > 0 && calendar.meetings.length > 0)
  const breakState = focus.breakState
  const breakLine = breakState && viewingToday ? breakSuggestion(lines, breakState.skip) : null
  const rows = (
    <>
      {breakState && viewingToday ? (
        <BreakBanner
          text={breakBannerText(breakLine)}
          canAct={breakLine !== null}
          onAct={() => {
            if (!breakLine) return
            track('break_suggestion_acted', { kind: breakLine.taskId ? 'action' : 'quick' })
            focus.setBreakState(null)
            onToggle(breakLine)
          }}
          onNext={() => focus.setBreakState({ ...breakState, skip: breakState.skip + 1 })}
          onDismiss={() => focus.setBreakState(null)}
        />
      ) : null}
      {calendar.showPrompt && viewingToday ? (
        <CalendarPromptRow
          onConnect={() => {
            hapticLight()
            nav.push('Calendars')
          }}
          onDismiss={() => calendar.hidePrompt()}
        />
      ) : null}
      {morningHeader ? (
        <SectionHeaderRow
          section="morning"
          count={{ done: morningHeader.done, total: morningHeader.total }}
          folded={morningHeader.folded}
          onToggle={() => toggleFold('morning', morningHeader.folded)}
          onAdd={viewingPast ? undefined : () => openRoutineAdd('morning', morningHeader.folded)}
        />
      ) : null}
      {morningHeader && !morningHeader.folded ? (
        <>
          {sectionList(morningLines)}
          {routineAddRow('morning')}
        </>
      ) : null}
      {planned === 0 && !focus.running && !viewingPast ? (
        <EmptyDayAddRow
          onPress={() => {
            hapticLight()
            setPickingAction(true)
          }}
        />
      ) : null}
      {doneLines.map((line) => renderLine(line, undefined))}
      {betweenIndex >= 0 ? (
        <InlineAddRow
          key="add-between"
          placeholder="Add a line, or find an action"
          label="Add a line here"
          open={addingAt === 'between'}
          onOpenChange={(next) => {
            // Each visit to the + starts its own run.
            seamAnchor.current = null
            setAddDraft('')
            setAddingAt(next ? 'between' : null)
          }}
          onDraftChange={setAddDraft}
          clearKey={addClear}
          onSubmit={(text) => addLine(text, rankAtSeam())}
        >
          {addingAt === 'between' ? matchRows(rankAtSeam) : null}
        </InlineAddRow>
      ) : null}
      <DragList
        items={dayItems}
        keyOf={(item) => item.key}
        canDrag={(item) => item.kind === 'line' && canReorder}
        canPass={(item) => item.kind === 'line' || item.kind === 'meeting'}
        renderRow={(item, handle) =>
          item.kind === 'meeting' ? (
            <MeetingAnchorRow label={meetingRowLabel(item.meeting)} passed={item.passed} />
          ) : (
            renderLine(item.line, handle)
          )
        }
        onReorder={({ data, from, to }) => {
          const moved = data[to]
          if (!moved || moved.kind !== 'line') return
          calendar.savePlacement(placementFromDayOrder(data))
          const nextOpen = linesInDayOrder(data)
          const nextFrom = openLines.findIndex((line) => line.id === moved.line.id)
          const nextTo = nextOpen.findIndex((line) => line.id === moved.line.id)
          if (nextFrom < 0 || nextTo < 0) return
          reorder({ data: [...doneLines, ...nextOpen], from: nextFrom + dayDone, to: nextTo + dayDone })
        }}
      />
      <InlineAddRow
        placeholder="Add a line, or find an action"
        label="Add a line at the end"
        open={addingAt === 'end'}
        onOpenChange={(next) => {
          setAddDraft('')
          setAddingAt(next ? 'end' : null)
        }}
        onDraftChange={setAddDraft}
        clearKey={addClear}
        onSubmit={addLine}
      >
        {addingAt === 'end' ? matchRows(() => undefined) : null}
      </InlineAddRow>
      {eveningHeader ? (
        <SectionHeaderRow
          section="evening"
          count={{ done: eveningHeader.done, total: eveningHeader.total }}
          folded={eveningHeader.folded}
          onToggle={() => toggleFold('evening', eveningHeader.folded)}
          onAdd={viewingPast ? undefined : () => openRoutineAdd('evening', eveningHeader.folded)}
        />
      ) : null}
      {eveningHeader && !eveningHeader.folded ? (
        <>
          {sectionList(eveningLines)}
          {routineAddRow('evening')}
        </>
      ) : null}
    </>
  )

  // The kit's EmptyState stretches to fill its parent. Scrolling content has
  // no height to fill, so it gets a block of its own to centre in.
  const empty = (
    <View layout={{ minHeight: activeQuery.isError ? 300 : 240 }}>
      <EmptyState
        icon={activeQuery.isError ? 'cloud-offline-outline' : 'sunny-outline'}
        title={
          activeQuery.isError
            ? `Couldn’t load ${viewingToday ? 'today' : 'that day'}`
            : viewingFuture
              ? 'Nothing planned'
              : viewingPast
                ? 'Nothing on that day'
                : 'A clear day'
        }
        body={
          activeQuery.isError
            ? 'Check your connection and try again.'
            : viewingFuture
              ? 'Write a line for that day. Routines that fall on it show here too.'
              : viewingPast
                ? 'Lines you wrote that day show here. Tick one, or move it to today.'
                : 'Write a line below, or start typing to find an action you already have.'
        }
      />
      {activeQuery.isError ? (
        <View layout={{ alignItems: 'center', paddingBottom: spacing.lg }}>
          <Button
            label="Try again"
            variant="secondary"
            size="md"
            fullWidth={false}
            loading={refreshing}
            onPress={refreshDay}
          />
        </View>
      ) : null}
    </View>
  )

  const repeatDays = repeatMask()
  const repeatLeaves =
    repeatLine !== null &&
    repeatLine.checkedAt === null &&
    isRepeatMask(repeatDays) &&
    !dayMatches(repeatDays, repeatLine.day)

  return (
    <View
      // Stands in for KeyboardAvoidingView: the inset is what the keyboard
      // covers above the safe area, which this view does not pad for.
      layout={{ flex: 1, paddingBottom: keyboard > 0 ? keyboard + insets.bottom : 0 }}
      style={{ background: colors.paper }}
    >
      <View layout={{ flex: 1 }}>
        {activeQuery.data === undefined && !activeQuery.isError ? (
          <View layout={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Spinner color={colors.brand} />
          </View>
        ) : (
          <Scroll
            key={activeDay}
            contentLayout={{ paddingTop: collapse.contentOffset, paddingBottom: LIST_BOTTOM_PAD }}
            onScroll={collapse.onScroll}
            // The padding above already clears the status bar.
            contentInsetAdjustmentBehavior="never"
            onRefresh={refreshDay}
            refreshing={refreshing}
            // The list starts under the header, so the spinner is pushed down into view.
            refreshOffset={collapse.contentOffset}
            refreshTint={colors.brand}
          >
            {viewingToday ? <InboxSection /> : null}
            {lines.length === 0 ? empty : null}
            {rows}
          </Scroll>
        )}
      </View>

      {/* After the list, so it draws over the rows it slides away from. */}
      <CollapsingScreenHeader topInset={insets.top} collapse={collapse}>
        <View gestureRecognizers={headerPan}>
          <DayHeader
            label={dayLabel}
            isToday={viewingToday}
            canBack={dayOffset > -MAX_PAST}
            canForward={dayOffset < MAX_FUTURE}
            onBack={() => stepDay(-1)}
            onForward={() => stepDay(1)}
            onToday={goToToday}
            onMenu={() => onOpenDrawer?.()}
            onInsights={() => nav.push('Insights')}
            onRefresh={isWide ? refreshAll : undefined}
            refreshing={refreshing}
            showMenu={!isWide}
            wide={isWide}
          />
          <DayProgress done={doneCount} total={lines.length} viewingFuture={viewingFuture} wide={isWide} />
          <DayMedalStrip medals={earnedMedals(lines, activeDay)} wide={isWide} />
        </View>
      </CollapsingScreenHeader>

      {dayCompleteOpen ? (
        <DayCompleteCelebration
          medals={earnedMedals(lines, today)}
          actionsCompleted={daySummary(lines, today).actionsCompleted}
          routinesChecked={daySummary(lines, today).routinesChecked}
          focusMinutes={
            [...focus.byTask.values()].reduce((sum, state) => sum + state.todayCount, 0) *
            cleanFocusMinutes(profile?.focus_minutes)
          }
          onDone={() => setDayCompleteOpen(false)}
        />
      ) : null}

      <PickActionSheet
        visible={pickingAction}
        takenTaskIds={takenTaskIds}
        onClose={() => setPickingAction(false)}
        onPick={(task) => {
          setPickingAction(false)
          pickTask({
            id: task.id,
            title: task.title,
            spaceName: task.space?.name ?? 'Circle',
            spaceColor: task.space?.color ?? 'sage',
          })
        }}
      />

      <AddSubstepSheet task={substepFor} onClose={() => setSubstepFor(null)} />
      <ScheduleDaySheet
        title={pickingDayFor ? todayLineTitle(pickingDayFor) : null}
        currentDay={pickingDayFor?.day ?? null}
        onPick={pickDay}
        onRemove={() => {
          const line = pickingDayFor
          setPickingDayFor(null)
          if (line) dropLine(line)
        }}
        onClose={() => setPickingDayFor(null)}
      />

      <FadeSheet
        visible={sheet !== null}
        wide={isWide}
        scroll
        onClose={() => closeSheet()}
        onClosed={() => {
          const next = afterClose.current
          afterClose.current = null
          next?.()
        }}
      >
        <SheetBottom
          layout={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md }}
          style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
        >
          <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
            <Text variant="sectionHeading" numberOfLines={2} layout={{ flex: 1 }}>
              {shown === 'edit'
                ? 'Edit line'
                : shown === 'repeat'
                  ? 'Repeat'
                  : shown === 'action'
                      ? 'Make it an action'
                      : shown === 'tick' && tickLine
                        ? todayLineTitle(tickLine)
                        : menuLine
                          ? todayLineTitle(menuLine)
                          : ''}
            </Text>
            <Pressable
              onPress={() => closeSheet()}
              layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="close" size={24} color={colors.inkSoft} />
            </Pressable>
          </View>
          {shown === 'menu' ? (
            <>
              {viewingToday && menuLine && canFocus(menuLine) && menuLine.checkedAt === null ? (
                <SheetAction
                  label={focus.running?.taskId === menuLine.taskId ? 'Stop focus session' : 'Start focus session'}
                  detail={`One circle is one session of ${profile?.focus_minutes ?? 30} minutes. Change it in Account.`}
                  onPress={() => {
                    const line = menuLine
                    if (!line) return
                    closeSheet(() => {
                      if (focus.running?.taskId === line.taskId) void focus.stopSession()
                      else void focus.startSession(line)
                    })
                  }}
                />
              ) : null}
              {menuLine?.taskId && menuLine.spaceId && !menuLine.routineId ? (
                <SheetAction
                  label="Add a sub-step"
                  detail="Break it into something small you can start on."
                  onPress={() => {
                    const line = menuLine
                    if (!line?.taskId || !line.spaceId) return
                    const target = { id: line.taskId, spaceId: line.spaceId, title: todayLineTitle(line) }
                    closeSheet(() => setSubstepFor(target))
                  }}
                />
              ) : null}
              {!menuLine?.taskId ? (
                <SheetAction label="Edit" onPress={() => menuLine && openEditor(menuLine)} />
              ) : null}
              {menuLine && canRescheduleTodayLine(menuLine) ? (
                <SheetAction
                  label={`Move to ${relativeDayLabel(moveTarget).toLowerCase()}`}
                  detail={moveTarget === today ? 'Brings it onto today.' : 'Takes it off today and puts it on tomorrow.'}
                  onPress={() => menuLine && moveToDay(menuLine, moveTarget)}
                />
              ) : null}
              {viewingFuture && menuLine?.virtual && menuLine.routineId && !routineAlreadyToday(menuLine) ? (
                <SheetAction
                  label="Move to today"
                  detail="Brings it onto today."
                  onPress={() => menuLine && moveLine(menuLine)}
                />
              ) : null}
              {menuLine?.taskId && !menuLine.routineId && canRescheduleTodayLine(menuLine) ? (
                <SheetAction
                  label="Pick a day…"
                  detail="Put it on another day of the week, or later."
                  onPress={() => {
                    const line = menuLine
                    if (!line) return
                    closeSheet(() => setPickingDayFor(line))
                  }}
                />
              ) : null}
              {menuLine?.routineId && menuLine.routineActive && !menuLine.routineId.startsWith('pending') ? (
                <SheetAction
                  label={menuLine.section === 'evening' ? 'Move to Morning routine' : 'Move to Evening routine'}
                  detail="Every day it repeats, it sits in that section."
                  onPress={() => {
                    const line = menuLine
                    if (!line?.routineId) return
                    const section: PlannerSection = line.section === 'evening' ? 'morning' : 'evening'
                    closeSheet()
                    setRoutineSection.mutate(
                      { routineId: line.routineId, section },
                      {
                        onSuccess: () => track('routine_section_changed', { to: section }),
                        onError: (error) => quietError('Couldn’t move that routine', error),
                      },
                    )
                  }}
                />
              ) : null}
              {menuLine && (!menuLine.taskId || menuLine.routineId) ? (
                <SheetAction
                  label={menuLine.routineActive ? `Repeat · ${repeatLabel(menuLine.repeatDays ?? EVERY_DAY)}` : 'Repeat'}
                  detail="Bring it back automatically on the days you pick."
                  onPress={() => openRepeat(menuLine)}
                />
              ) : null}
              {menuLine && canMakeTodayAction(menuLine) ? (
                <SheetAction
                  label="Convert to action"
                  detail="Add it to a circle as an action. The line stays here."
                  onPress={() => menuLine && openMakeAction(menuLine)}
                />
              ) : null}
              {menuLine?.routineId && menuLine.routineActive ? (
                <SheetAction
                  label={viewingToday ? 'Remove from today' : 'Remove from that day'}
                  detail="It comes back on the next day it repeats."
                  onPress={() => menuLine && removeFromDay(menuLine)}
                />
              ) : viewingFuture ? (
                <SheetAction
                  label={dropLabel}
                  destructive
                  detail="Removes it from that day."
                  onPress={() => menuLine && removeFromDay(menuLine)}
                />
              ) : (
                <SheetAction
                  label={dropLabel}
                  destructive
                  detail={
                    menuLine?.taskId
                      ? viewingToday
                        ? 'Takes it off today. The action stays in its circle.'
                        : 'Takes it off that day. The action stays in its circle.'
                      : viewingToday
                        ? 'Takes it off today.'
                        : 'Takes it off that day.'
                  }
                  onPress={() => menuLine && dropLine(menuLine)}
                />
              )}
              {menuLine?.routineActive ? (
                <SheetAction
                  label="Delete routine"
                  destructive
                  onPress={() => menuLine && void deleteRoutine(menuLine)}
                />
              ) : null}
            </>
          ) : null}
          {shown === 'edit' ? (
            <>
              <SheetInput value={editDraft} onChangeText={setEditDraft} placeholder="The line" autoFocus onSubmitEditing={saveEdit} />
              <SheetAction label="Save" onPress={saveEdit} />
              {editLine?.routineActive ? (
                <SheetAction
                  label="Delete routine"
                  destructive
                  onPress={() => editLine && void deleteRoutine(editLine)}
                />
              ) : null}
            </>
          ) : null}
          {shown === 'repeat' ? (
            <>
              <RepeatPicker
                choice={repeatChoice}
                onChoice={setRepeatChoice}
                customDays={customDays}
                onCustomDays={setCustomDays}
              />
              {repeatLine && !repeatLine.routineActive ? (
                <View layout={{ gap: spacing.sm }}>
                  <Text variant="meta" color={colors.inkSoft}>
                    Part of your
                  </Text>
                  <View layout={{ flexDirection: 'row', gap: spacing.sm }}>
                    {(['morning', 'evening'] as const).map((section) => (
                      <Pressable
                        key={section}
                        onPress={() => {
                          hapticLight()
                          setRepeatSection(section)
                        }}
                        layout={{ flex: 1, alignItems: 'center', paddingVertical: spacing.sm }}
                        style={{
                          background: repeatSection === section ? colors.brand : colors.surfaceAlt,
                          cornerRadius: radii.button,
                        }}
                      >
                        <Text variant="bodyMedium" color={repeatSection === section ? colors.onBrand : colors.ink}>
                          {section === 'morning' ? 'Morning routine' : 'Evening routine'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
              {repeatLeaves ? (
                <Text variant="meta" color={colors.inkSoft}>
                  This day isn’t included, so the line leaves today and comes back on the days you picked.
                </Text>
              ) : null}
              <SheetAction label="Save" onPress={saveRepeat} />
              {repeatLine?.routineActive ? (
                <SheetAction
                  label="Delete routine"
                  destructive
                  onPress={() => repeatLine && void deleteRoutine(repeatLine)}
                />
              ) : null}
            </>
          ) : null}
          {shown === 'tick' ? (
            <>
              <Text variant="meta" color={colors.inkSoft}>
                Ticking this also updates the action. Unticking later only clears the line.
              </Text>
              <SheetAction
                label="Done for today"
                detail="Keep the action in progress"
                quiet
                onPress={() => chooseTick('today')}
              />
              <SheetAction label="Finished" detail="Mark the action done" quiet onPress={() => chooseTick('done')} />
            </>
          ) : null}
          {shown === 'action' ? (
            <>
              <Text variant="meta" color={colors.inkSoft}>
                It stays on this line, in the same place.
              </Text>
              {writableCircles.map((space) => (
                <Pressable
                  key={space.id}
                  onPress={() => chooseCircle(space)}
                  layout={choiceLayout}
                  style={{ background: colors.surfaceAlt, cornerRadius: radii.button }}
                >
                  <AccentDot color={resolveAccent(space.color)} size={8} />
                  <Text variant="bodyMedium" numberOfLines={1} layout={{ flex: 1 }}>
                    {space.name}
                  </Text>
                </Pressable>
              ))}
              {writableCircles.length === 0 ? (
                <Text variant="meta" color={colors.inkSoft}>
                  You need a circle you can add to.
                </Text>
              ) : null}
            </>
          ) : null}
        </SheetBottom>
      </FadeSheet>
    </View>
  )
}
