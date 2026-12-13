// Ported from src/components/TodayView.tsx. The header, the line row, the
// suggestions and the sheet pieces live in ./today.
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
// - Swipe actions. There are none. Edit is a tap on the line; Tomorrow, Drop,
//   Today (move to today) and Remove are all in the menu a long press opens,
//   where the Expo app already had them.
// - The header is fixed (see ./CollapsingHeader), so the list starts under it
//   instead of scrolling behind it.
// - The list is a Scroll with one row per line. A day is short (the free plan
//   caps it), and NitroUI's List could not hold the inline add rows.
// - No pull-to-refresh (only List has it). The "couldn't load" state gets a
//   Try again button that runs what the pull ran, and its copy says so.
// - Sideways flicks step the day from the header only. On the list a pan
//   recognizer would compete with scrolling; the chevrons do the same job.
// - The edit sheet saves with its Save button: inputs have no submit event.
//
// The Planner ("build your best day"), on the one-list model agreed for Trove:
// - One list for the day. Morning and Evening routines sit at its edges under
//   folding headers; everything else is the day's own run of lines. There is
//   no "Today's 3" or "Rest of the day" section.
// - A focus pick is a mark on a line (a green edge and focus circles), as many
//   as you like. Picking lifts a line to the top of the open lines once; after
//   that it drags anywhere. Un-picking leaves it where it is.
// - Each of Morning, the day and Evening is its own DragList, so a drag stays
//   inside its section.
// - There is no floating + any more. The add row under the day offers actions
//   you already have as you type, so you pull one in or write a new line where
//   you are. "Suggested from Mine" stays.
//
// Dropped: the wide (tablet and desktop) layout and everything web-only (hover
// menu, right-click menu, the focused row and its Delete key); row entering
// and layout animations; the letter-by-letter date title; the animated fill
// of the progress line; strikethrough on ticked lines (they stay faint, next
// to a filled checkbox); the lifted row's shadow, which later rows would draw
// over; dismissing the keyboard by dragging the list; accessibility props.

import {
  useKeyboardInset,
  useSafeAreaInsets,
  View,
  type LinearGradientBackground,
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
  useDayState,
  useDeleteTodayItem,
  useDismissTodayItem,
  useDismissTodaySuggestion,
  useMoveTodayItem,
  useMoveTodayItemToDay,
  useOpenTaskChoices,
  usePlaceTodayRoutine,
  usePlannerFinishStats,
  useRenameTodayItem,
  useRestoreTodayItem,
  useSetFocusPicks,
  useSetRoutineSection,
  useSetTodayRepeat,
  useSkipTodayRoutine,
  useTodayList,
  useTodaySuggestions,
  useTomorrowPlan,
  useUpdateTodayRoutine,
  useYesterdayList,
  type TodaySuggestion,
} from '@/data/today'
import { useFocusSession } from '@/hooks/useFocusSession'
import { useFoldOverrides } from '@/hooks/usePlannerDeviceState'
import { track } from '@/lib/analytics'
import { celebrate } from '@/lib/celebrate'
import { alertDialog, confirmDialog } from '@/lib/dialog'
import { formatDayLabel } from '@/lib/format'
import { hapticLight, hapticMedium, hapticSelection, hapticSuccess } from '@/lib/haptics'
import { breakBannerText, breakSuggestion, canFocus, circleRow, showsCircles } from '@/lib/focus'
import { useMomentumChime } from '@/lib/momentumSound'
import {
  buildPlannerRows,
  defaultRepeatSection,
  foldState,
  guardrail,
  linesTowardCap,
  plannedLines,
  risingRanks,
  togglePick,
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
import { useWindowSize } from '@/platform/window'
import { colors, radii, resolveAccent, spacing } from '@/theme/tokens'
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
import { BreakBanner, FocusRow, GuardrailRow, PickStepRow, SectionHeaderRow } from './planner/PlannerRows'
import { DayHeader, DayProgress, useDayPan } from './today/DayHeader'
import {
  choiceLayout,
  CircleBadge,
  RepeatPicker,
  SheetAction,
  SheetInput,
  type RepeatChoice,
} from './today/parts'
import { SuggestionsSection } from './today/SuggestionsSection'
import { TodayLineRow } from './today/TodayLineRow'

const EMPTY_TODAY_LINES: TodayLine[] = []

const MAX_FUTURE = 10 // how many days ahead you can plan
const MAX_PAST = 365 // generous backward bound; empty days just read empty

// Room under the last row.
const LIST_BOTTOM_PAD = 48
// How many of your open actions the add row offers as you type.
const ADD_MATCHES = 4

type DayScope = 'yesterday' | 'today' | 'tomorrow'

/** Which sheet is showing. pick chooses the day's focus. */
type SheetMode = 'menu' | 'edit' | 'repeat' | 'tick' | 'pick' | 'action'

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
  const nav = useNav()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()
  const windowSize = useWindowSize()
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
  const [actionLine, setActionLine] = useState<TodayLine | null>(null)
  // Which add row is open, if any. Held here so it survives the row it sits
  // under changing as lines are ticked and added.
  const [addingAt, setAddingAt] = useState<AddAt | null>(null)
  // What is typed in the open add row, for matching actions you already have.
  const [addDraft, setAddDraft] = useState('')
  const [addClear, setAddClear] = useState(0)
  // The pick sheet's working set of picks.
  const [pickDraft, setPickDraft] = useState<string[]>([])
  const [repeatSection, setRepeatSection] = useState<PlannerSection>('morning')
  // The last line written at the +, so the next one goes under it, not above.
  const seamAnchor = useRef<string | null>(null)
  const todayQuery = useTodayList(today)
  const pastQuery = useYesterdayList(viewingPast ? activeDay : '')
  const futureQuery = useTomorrowPlan(viewingFuture ? activeDay : '')
  const suggestionDay = viewingFuture ? activeDay : today
  const suggestionsQuery = useTodaySuggestions(suggestionDay, !viewingPast)
  const { data: spaces = [] } = useSpaces()
  const activeQuery = viewingPast ? pastQuery : viewingFuture ? futureQuery : todayQuery
  const lines = activeQuery.data ?? EMPTY_TODAY_LINES
  const [refreshing, setRefreshing] = useState(false)
  const addText = useAddTodayText(activeDay)
  const addTask = useAddTodayTask(activeDay)
  const { isPro } = usePro()
  const { userId } = useAuth()
  const { data: profile } = useProfile()
  // Today and tomorrow have a Pick step; other days do not.
  const pickable = dayOffset === 0 || dayOffset === 1
  const dayState = useDayState(activeDay, pickable)
  const setPicks = useSetFocusPicks()
  const addRoutine = useAddTodayRoutine(activeDay)
  const setRoutineSection = useSetRoutineSection()
  const finishStats = usePlannerFinishStats(today, viewingToday)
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
  const placeRoutine = usePlaceTodayRoutine()
  const updateRoutine = useUpdateTodayRoutine()
  const rename = useRenameTodayItem()
  const setRepeat = useSetTodayRepeat()
  const remove = useDeleteTodayItem()
  const dismiss = useDismissTodayItem()
  const restore = useRestoreTodayItem()
  const skipRoutine = useSkipTodayRoutine()
  const dismissSuggestion = useDismissTodaySuggestion(suggestionDay)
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
  const guard = guardrail(planned, finishStats.data)
  const showGuard = (viewingToday || viewingFuture) && guard.show
  const plannerRows = useMemo(
    () =>
      buildPlannerRows({
        lines,
        picked: Boolean(dayState.data?.pickedAt),
        folded: { morning: folded.morning, evening: folded.evening },
        pickable,
        guardrail: showGuard ? guard.text : null,
        // Keeps the Morning header, with its + and the Pick step, on today and
        // tomorrow even before there are morning routines.
        morningGhost: true,
      }),
    [lines, dayState.data?.pickedAt, folded.morning, folded.evening, pickable, showGuard, guard.text],
  )
  const guardShownFor = useRef<string | null>(null)
  useEffect(() => {
    if (!showGuard || guardShownFor.current === activeDay) return
    guardShownFor.current = activeDay
    track('guardrail_shown', { planned, threshold: guard.threshold, personalised: guard.personalised })
  }, [showGuard, activeDay, planned, guard.threshold, guard.personalised])
  const suggestions = viewingPast ? [] : (suggestionsQuery.data ?? [])
  const writableCircles = spaces.filter((space) => canWrite(space.role))
  const doneCount = useMemo(() => lines.filter((line) => line.checkedAt !== null).length, [lines])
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

  function toggleFold(section: PlannerSection, isFolded: boolean) {
    hapticLight()
    fold.setOverride(section, isFolded ? 'open' : 'folded')
    track('planner_section_toggled', { section, to: isFolded ? 'open' : 'folded' })
  }

  /** Lines that can be picked for focus on this day: the day's own, not routines or previews. */
  const pickCandidates = useMemo(
    () => ordered.filter((line) => !line.routineId && !line.virtual && !line.id.startsWith('pending')),
    [ordered],
  )
  const currentPicks = useMemo(() => pickCandidates.filter((line) => line.focused).map((line) => line.id), [pickCandidates])

  function savePicks(picks: string[]) {
    const ranks = risingRanks(lines, picks)
    setPicks.mutate(
      { day: activeDay, picks, ranks },
      {
        onSuccess: () => track('picks_completed', { count: picks.length, day: viewingToday ? 'today' : 'tomorrow' }),
        onError: (error) => quietError('Couldn’t save your focus', error),
      },
    )
  }

  function openPicks() {
    hapticLight()
    setPickDraft(currentPicks)
    setSheet('pick')
  }

  function finishPicks() {
    const picks = pickCandidates.filter((line) => pickDraft.includes(line.id)).map((line) => line.id)
    closeSheet()
    hapticSuccess()
    savePicks(picks)
  }

  /** From the line's menu: pick it, or remove it from the day's focus. */
  function toggleFocus(line: TodayLine) {
    closeSheet()
    hapticLight()
    savePicks(togglePick(currentPicks, line.id))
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
    const line = tickLine
    const taskId = line?.taskId
    if (!line || !taskId) return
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

  function planLine(line: TodayLine, action: 'tomorrow' | 'not-today') {
    closeSheet()
    if (!canRescheduleTodayLine(line)) return
    if (action === 'tomorrow') {
      moveDay.mutate(
        { id: line.id, day: tomorrow },
        {
          onSuccess: () => {
            showUndoToast('Moved to tomorrow', () => {
              moveDay.mutate(
                { id: line.id, day: today },
                { onError: (error) => quietError('Couldn’t undo that', error) },
              )
            })
          },
          onError: (error) => quietError('Couldn’t move that line', error),
        },
      )
      return
    }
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

  function addSuggestion(item: TodaySuggestion) {
    hapticMedium()
    addTask.mutate(
      {
        taskId: item.taskId,
        title: item.title,
        spaceName: item.spaceName,
        spaceColor: item.spaceColor,
      },
      { onError: (error) => quietError('Couldn’t add that action', error) },
    )
  }

  function hideSuggestion(item: TodaySuggestion) {
    hapticLight()
    dismissSuggestion.mutate(item.taskId, {
      onError: (error) => quietError('Couldn’t dismiss that', error),
    })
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
    void Promise.all([
      activeQuery.refetch(),
      viewingPast ? Promise.resolve() : suggestionsQuery.refetch(),
      minSpin,
    ]).finally(() => setRefreshing(false))
  }

  function openMenu(line: TodayLine) {
    hapticLight()
    setMenuLine(line)
    setSheet('menu')
  }

  /** The circles and the session control under an action, when it has any. */
  function focusBelow(line: TodayLine) {
    if (viewingFuture && !line.focused) return undefined
    const state = line.taskId ? (focus.byTask.get(line.taskId) ?? null) : null
    if (!showsCircles(line, state)) return undefined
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
        focused={Boolean(line.focused)}
        below={focusBelow(line)}
      />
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
  const pickStep = plannerRows.find((row): row is Extract<PlannerRow, { kind: 'pickStep' }> => row.kind === 'pickStep')
  const morningLines = plannerRows.flatMap((row) => (row.kind === 'line' && row.zone === 'morning' ? [row.line] : []))
  const eveningLines = plannerRows.flatMap((row) => (row.kind === 'line' && row.zone === 'evening' ? [row.line] : []))

  // Ticked lines lead and stay put. The + rides under the last of them as a
  // row of its own, and the open lines below it are the ones that drag.
  const doneLines = ordered.slice(0, dayDone)
  const openLines = ordered.slice(dayDone)
  const canReorder = openLines.length > 1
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
      {morningHeader ? (
        <SectionHeaderRow
          section="morning"
          count={{ done: morningHeader.done, total: morningHeader.total }}
          folded={morningHeader.folded}
          needsPicks={morningHeader.needsPicks}
          onToggle={() => toggleFold('morning', morningHeader.folded)}
          onAdd={viewingPast ? undefined : () => setAddingAt('morning')}
        />
      ) : null}
      {morningHeader && !morningHeader.folded ? (
        <>
          {sectionList(morningLines)}
          {routineAddRow('morning')}
          {pickStep ? <PickStepRow picked={pickStep.picked} done={pickStep.done} onPress={openPicks} /> : null}
        </>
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
        items={openLines}
        keyOf={(line) => line.id}
        // With one open line there is nowhere to move it to.
        canDrag={() => canReorder}
        renderRow={renderLine}
        onReorder={({ data, from, to }) =>
          reorder({ data: [...doneLines, ...data], from: from + dayDone, to: to + dayDone })
        }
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
      {showGuard ? <GuardrailRow text={guard.text} /> : null}
      {eveningHeader ? (
        <SectionHeaderRow
          section="evening"
          count={{ done: eveningHeader.done, total: eveningHeader.total }}
          folded={eveningHeader.folded}
          needsPicks={false}
          onToggle={() => toggleFold('evening', eveningHeader.folded)}
          onAdd={viewingPast ? undefined : () => setAddingAt('evening')}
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

  // The add-action list scrolls under a pinned title + search; capped so the
  // header stays on screen when the keyboard is up.
  const pickerListMax = Math.round(windowSize.height * 0.56)

  return (
    <View
      // Stands in for KeyboardAvoidingView: the inset is what the keyboard
      // covers above the safe area, which this view does not pad for.
      layout={{ flex: 1, paddingBottom: keyboard > 0 ? keyboard + insets.bottom : 0 }}
      style={{ background: colors.paper }}
    >
      <CollapsingScreenHeader
        topInset={insets.top}
        onLayout={collapse.onLayout}
        animatedStyle={collapse.animatedStyle}
        pointerEvents={collapse.pointerEvents}
      >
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
          />
          <DayProgress done={doneCount} total={lines.length} viewingFuture={viewingFuture} />
        </View>
      </CollapsingScreenHeader>

      <View layout={{ flex: 1 }}>
        {activeQuery.data === undefined && !activeQuery.isError ? (
          <View layout={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Spinner color={colors.brand} />
          </View>
        ) : (
          <Scroll
            key={activeDay}
            contentLayout={{ paddingTop: collapse.contentOffset, paddingBottom: LIST_BOTTOM_PAD }}
          >
            {viewingToday ? <InboxSection /> : null}
            {lines.length === 0 && suggestions.length === 0 ? empty : null}
            {rows}
            {suggestions.length === 0 ? null : (
              <SuggestionsSection items={suggestions} onAdd={addSuggestion} onDismiss={hideSuggestion} />
            )}
          </Scroll>
        )}
      </View>

      <FadeSheet
        visible={sheet !== null}
        // Follows the sheet that is on screen, so it does not change (and
        // remount the content) while the picker is sliding away.
        scroll={shown !== 'pick'}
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
                  : shown === 'pick'
                    ? viewingToday
                      ? 'Today’s focus'
                      : 'Tomorrow’s focus'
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
              <SheetAction label="Edit" onPress={() => menuLine && openEditor(menuLine)} />
              {menuLine?.taskId ? (
                <SheetAction
                  label="Open action"
                  detail="Jump to this action in its circle."
                  onPress={() => {
                    const taskId = menuLine?.taskId
                    if (!taskId) return
                    closeSheet(() => nav.push('Task', { id: taskId }))
                  }}
                />
              ) : null}
              {pickable && menuLine && pickCandidates.some((line) => line.id === menuLine.id) ? (
                <SheetAction
                  label={menuLine.focused ? 'Remove from focus' : 'Pick for focus'}
                  detail={
                    menuLine.focused
                      ? 'It stays where it is in the day.'
                      : 'Marks it as one of the day’s focus and lifts it to the top.'
                  }
                  onPress={() => menuLine && toggleFocus(menuLine)}
                />
              ) : null}
              {viewingToday && menuLine && canFocus(menuLine) && menuLine.checkedAt === null ? (
                <SheetAction
                  label={focus.running?.taskId === menuLine.taskId ? 'Stop the focus session' : 'Start a focus session'}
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
              <SheetAction
                label={menuLine?.routineActive ? `Repeat · ${repeatLabel(menuLine.repeatDays ?? EVERY_DAY)}` : 'Repeat'}
                detail="Bring it back automatically on the days you pick."
                onPress={() => {
                  if (menuLine) openRepeat(menuLine)
                }}
              />
              {menuLine && canMakeTodayAction(menuLine) ? (
                <SheetAction
                  label="Convert to action"
                  detail="Add it to a circle as an action. The line stays here."
                  onPress={() => menuLine && openMakeAction(menuLine)}
                />
              ) : null}
              {viewingToday && menuLine && canRescheduleTodayLine(menuLine) ? (
                <SheetAction
                  label="Send to tomorrow"
                  detail="Moves off today onto tomorrow."
                  onPress={() => menuLine && planLine(menuLine, 'tomorrow')}
                />
              ) : null}
              {viewingPast && menuLine && canRescheduleTodayLine(menuLine) ? (
                <SheetAction
                  label="Move to today"
                  detail="Brings it onto today."
                  onPress={() => menuLine && bringToToday(menuLine)}
                />
              ) : null}
              {viewingFuture && menuLine && !(menuLine.virtual && routineAlreadyToday(menuLine)) ? (
                <SheetAction
                  label="Move to today"
                  detail="Brings it onto today."
                  onPress={() => menuLine && moveLine(menuLine)}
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
                  label="Drop"
                  destructive
                  detail="Removes it from that day."
                  onPress={() => menuLine && removeFromDay(menuLine)}
                />
              ) : (
                <SheetAction
                  label="Drop"
                  detail={
                    menuLine?.taskId
                      ? viewingToday
                        ? 'Takes it off today. The action stays in its circle.'
                        : 'Takes it off that day. The action stays in its circle.'
                      : viewingToday
                        ? 'Takes it off today.'
                        : 'Takes it off that day.'
                  }
                  onPress={() => menuLine && planLine(menuLine, 'not-today')}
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
              <SheetInput value={editDraft} onChangeText={setEditDraft} placeholder="The line" autoFocus />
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
          {shown === 'pick' ? (
            <>
              <Text variant="meta" color={colors.inkSoft}>
                Mark what matters most. As many as you like. New picks move to the top of the day once; after that
                they stay where you put them.
              </Text>
              <View>
                <Scroll
                  layout={{ flex: 0, flexShrink: 1, maxHeight: pickerListMax }}
                  contentLayout={{ gap: spacing.sm, paddingTop: spacing.xs, paddingBottom: spacing.sm }}
                >
                  {pickCandidates
                    .filter((line) => line.checkedAt === null)
                    .map((line) => {
                      const on = pickDraft.includes(line.id)
                      return (
                        <Pressable
                          key={line.id}
                          onPress={() => {
                            hapticSelection()
                            setPickDraft((current) => togglePick(current, line.id))
                          }}
                          layout={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                            paddingVertical: spacing.md,
                            paddingHorizontal: spacing.md,
                          }}
                          style={{ background: on ? colors.brandSoft : colors.surfaceAlt, cornerRadius: radii.button }}
                        >
                          <Icon name={on ? 'star' : 'star-outline'} size={20} color={on ? colors.brand : colors.inkFaint} />
                          <View layout={{ flex: 1, gap: 2 }}>
                            <Text variant="bodyMedium" numberOfLines={2}>
                              {todayLineTitle(line)}
                            </Text>
                            {line.spaceName ? <CircleBadge name={line.spaceName} color={line.spaceColor} /> : null}
                          </View>
                        </Pressable>
                      )
                    })}
                  {pickCandidates.every((line) => line.checkedAt !== null) ? (
                    <Text variant="meta" color={colors.inkSoft}>
                      Nothing open on this day yet. Add a few lines, then pick.
                    </Text>
                  ) : null}
                </Scroll>
                <View
                  isUserInteractionEnabled={false}
                  layout={{ position: 'absolute', top: 0, left: 0, right: 0, height: 12 }}
                  style={{ background: PICKER_FADE }}
                />
              </View>
              <SheetAction
                label={pickDraft.length > 0 ? `Done · ${pickDraft.length} picked` : 'Done'}
                onPress={finishPicks}
              />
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

// colors.surface fading to clear, top to bottom.
const PICKER_FADE: LinearGradientBackground = {
  type: 'linear-gradient',
  colors: [colors.surface, 'rgba(251, 246, 236, 0)'],
  start: { x: 0.5, y: 0 },
  end: { x: 0.5, y: 1 },
}
