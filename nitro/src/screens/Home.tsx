// Ported from src/app/(app)/_layout.tsx and src/app/(app)/index.tsx.
//
// The drawer. The Expo app used expo-router's Drawer navigator. NitroUI has
// none, so the drawer is part of this screen: an Overlay holding a dimmed
// backdrop and a 300-wide panel that slides in from the left, opened by the
// menu button in each view's header. On wide windows (iPad, Mac) the circles
// list is a permanent sidebar instead, with no drawer or menu button.
//
// Dropped:
// - The edge swipe that opened the drawer. On Android a pan recognizer over a
//   scroll view steals the scroll.
// - `status=todo` on the new-action link. The TaskNew route has no such
//   parameter and new actions start as to-do.
// - Accessibility props and `hitSlop`.
//
// Changed:
// - The action list is NitroUI's recycling List. Its empty state is a row of
//   the list, so pulling to refresh still works on it.

import {
  AnimationCurve,
  ListDataSource,
  List,
  useSafeAreaInsets,
  View,
  type ListItem,
  type ListRenderers,
  type ViewRef,
} from 'nitro-ui-renderer'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'

import { useTaskMediaForTasks, type Attachment } from '@/data/attachments'
import { useRoster } from '@/data/members'
import { useCreateNote, useNotes } from '@/data/notes'
import { useProjects } from '@/data/projects'
import { useSpaces } from '@/data/spaces'
import { useMoveTaskStatus, useTasks, useUpdateTaskRank } from '@/data/tasks'
import {
  useScheduledTaskDays,
  useScheduleTaskOnDay,
  useTodayTaskLinks,
  useToggleTodayTask,
  useUnscheduleTask,
  type ScheduledTaskDay,
} from '@/data/today'
import { CircleMenuSheet } from '@/features/CircleMenuSheet'
import { CollapsingScreenHeader, useCollapsingHeader } from '@/features/CollapsingHeader'
import { GoalsView } from '@/features/GoalsView'
import { MineMenuSheet } from '@/features/MineMenuSheet'
import { ProjectFormSheet } from '@/features/ProjectFormSheet'
import { NotesPane } from '@/features/NotesPane'
import { ProjectsPane, type ProjectStat } from '@/features/ProjectsPane'
import { planDayLabel, ScheduleDaySheet } from '@/features/ScheduleDaySheet'
import { KanbanBoard } from '@/features/KanbanBoard'
import { SelectionActionBar, SelectionHeader } from '@/features/SelectionChrome'
import { SpacesDrawer } from '@/features/SpacesDrawer'
import { SegmentTabs } from '@/features/StatusSegmented'
import { TaskReorderList } from '@/features/TaskReorderList'
import { TaskRow } from '@/features/TaskRow'
import { TodayView } from '@/features/TodayView'
import { useIsWide } from '@/hooks/useIsWide'
import { taskMatchesAssigneeFilter, UNASSIGNED_FILTER } from '@/lib/assignees'
import { sortTasksByRank, sortTasksByUrgency } from '@/lib/board'
import { GOALS_VIEW_ID } from '@/lib/goals'
import { hapticLight } from '@/lib/haptics'
import { MINE_VIEW_ID } from '@/lib/mine'
import { rankAfterStepDown, rankAfterStepUp } from '@/lib/rank'
import { localToday, TODAY_VIEW_ID } from '@/lib/today'
import {
  canManage,
  canWrite,
  type ListStatus,
  type Project,
  type RosterMember,
  type SpaceWithMeta,
  type TaskStatus,
  type TaskWithRefs,
} from '@/lib/types'
import { useAndroidBack } from '@/nav/androidBack'
import { useNav } from '@/nav/navigation'
import { SelectionProvider, useSelection } from '@/providers/SelectionProvider'
import { useSelectedSpace } from '@/providers/SpaceProvider'
import { radii, spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { afterAnimation, onNextFrame } from '@/ui/animation'
import { Divider } from '@/ui/Divider'
import { EmptyState } from '@/ui/EmptyState'
import { Icon, type IconName } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Overlay } from '@/ui/Overlay'
import { Pressable } from '@/ui/Pressable'
import { floatingShadow } from '@/ui/shadows'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

const EMPTY_COPY: Record<ListStatus, { title: string; body: string }> = {
  todo: { title: 'All clear', body: 'Nothing to do right now. Tap the plus to add the next thing.' },
  done: { title: 'Nothing done yet', body: 'Finished tasks land here. A good place to see what got carried.' },
}

/**
 * The signed-in root: the main content, and the circles list that switches
 * it. Phones get the list in a slide-over drawer; wide windows keep it open
 * as a sidebar.
 */
export function Home() {
  const colors = useColors()
  const { selectedSpaceId } = useSelectedSpace()
  const isWide = useIsWide()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const openDrawer = useCallback(() => setDrawerOpen(true), [])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  // A window widened with the drawer open shows the sidebar instead.
  if (isWide && drawerOpen) setDrawerOpen(false)
  useAndroidBack(drawerOpen, closeDrawer)

  return (
    <View layout={{ flex: 1, flexDirection: 'row' }} style={{ background: colors.paper }}>
      {isWide ? <Sidebar /> : null}
      <View layout={{ flex: 1 }}>
        {selectedSpaceId === TODAY_VIEW_ID ? (
          <TodayView onOpenDrawer={openDrawer} />
        ) : selectedSpaceId === GOALS_VIEW_ID ? (
          <GoalsView onOpenDrawer={openDrawer} />
        ) : (
          <SelectionProvider key={selectedSpaceId}>
            <SpaceBoard onOpenDrawer={openDrawer} />
          </SelectionProvider>
        )}
      </View>
      <Drawer open={drawerOpen} onClose={closeDrawer} />
    </View>
  )
}

function noop() {}

/** The permanent circles sidebar on wide windows, with a hairline on its right edge. */
function Sidebar() {
  return (
    <>
      <SpacesDrawer onClose={noop} />
      <Divider vertical />
    </>
  )
}

const DRAWER_WIDTH = 300

// The two views are created hidden, so no frame shows the drawer open before
// it slides in. The animations then move them, and these never change, so a
// re-render does not put the views back.
// They change only with the light or dark setting.
const backdropHidden = (colors: Palette) => ({ background: colors.scrim, opacity: 0 }) as const
const panelHidden = (colors: Palette) => ({ background: colors.surface, translateX: -DRAWER_WIDTH }) as const

/**
 * The slide-over panel holding the circles list. It is mounted only while it
 * is open or closing, like the kit's FadeSheet.
 */
function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [rendered, setRendered] = useState(open)
  if (open && !rendered) setRendered(true)

  if (!rendered) return null
  return (
    <Overlay>
      <DrawerLayer open={open} onClose={onClose} onHidden={() => setRendered(false)} />
    </Overlay>
  )
}

function DrawerLayer({ open, onClose, onHidden }: { open: boolean; onClose: () => void; onHidden: () => void }) {
  const colors = useColors()
  const hidden = useMemo(() => ({ backdrop: backdropHidden(colors), panel: panelHidden(colors) }), [colors])
  const backdrop = useRef<ViewRef | null>(null)
  const panel = useRef<ViewRef | null>(null)
  const onHiddenRef = useRef(onHidden)
  onHiddenRef.current = onHidden

  // The backdrop fades and the panel slides, natively on the two views.
  useEffect(() => {
    const dim = backdrop.current
    const sheet = panel.current
    if (dim === null || sheet === null) return

    if (open) {
      dim.animate(0.28, AnimationCurve.EaseOut, () => {
        dim.opacity = 1
      }).startAnimation()
      sheet.animate(0.28, AnimationCurve.EaseOut, () => sheet.setTranslation(0, 0, 0)).startAnimation()
      return
    }

    // Picking a row closes the drawer and mounts the next view in one render.
    // The close waits a frame, so it plays over that view once it is drawn.
    let cancelHidden: (() => void) | undefined
    const cancelStart = onNextFrame(() => {
      dim.animate(0.2, AnimationCurve.EaseIn, () => {
        dim.opacity = 0
      }).startAnimation()
      sheet.animate(0.2, AnimationCurve.EaseIn, () => sheet.setTranslation(-DRAWER_WIDTH, 0, 0)).startAnimation()
      cancelHidden = afterAnimation(0.2, () => onHiddenRef.current())
    })
    return () => {
      cancelStart()
      cancelHidden?.()
    }
  }, [open])

  return (
    <View isUserInteractionEnabled={open} layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
      <Pressable
        ref={backdrop}
        feedback="none"
        onPress={onClose}
        layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        style={hidden.backdrop}
      />
      <View
        ref={panel}
        layout={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: DRAWER_WIDTH }}
        style={hidden.panel}
      >
        <SpacesDrawer onClose={onClose} />
      </View>
    </View>
  )
}

const MINE_EMPTY: Record<ListStatus, { title: string; body: string }> = {
  todo: {
    title: 'Nothing assigned to you',
    body: 'Tasks handed to you, in any circle, show up here.',
  },
  done: {
    title: 'Nothing finished yet',
    body: 'Completed tasks that were yours collect here.',
  },
}

// Stable fallbacks for queries that have not loaded, so the memoised lists
// below do not rebuild on every render while they wait.
const NO_SPACES: SpaceWithMeta[] = []
const NO_TASKS: TaskWithRefs[] = []
const NO_ROSTER: RosterMember[] = []
const NO_PROJECTS: Project[] = []
const NO_NOTES: import('@/lib/notes').Note[] = []
const NO_LINKS: Record<string, string> = {}
const NO_PLANS: Record<string, ScheduledTaskDay> = {}

// The bottom padding clears the floating buttons.
const LIST_PADDING = { left: spacing.lg, right: spacing.lg, top: spacing.sm, bottom: 120 }
// Reorder rows run edge to edge.
const REORDER_PADDING = { top: spacing.sm, bottom: 120 }

type EmptyCopy = { icon?: IconName; title: string; body: string }

const LOAD_ERROR: EmptyCopy = {
  icon: 'cloud-offline-outline',
  title: 'Could not load tasks',
  body: 'Pull to refresh and try again.',
}

/** Everything a task row shows. Rows are recycled, so nothing lives in the row. */
type TaskRowData = {
  task: TaskWithRefs
  canWrite: boolean
  showSpaceTag: boolean
  media: Attachment[] | undefined
  /** The day the action is planned on, if any. */
  planDay: string | null
  /** The rank one step up or down, when the row can be nudged that way. */
  upRank: string | null
  downRank: string | null
}

type BoardRows = {
  task: TaskRowData
  empty: EmptyCopy
}

/** What a row can do. Read through a ref, so rows always call the latest. */
type RowActions = {
  open: (task: TaskWithRefs) => void
  move: (task: TaskWithRefs, status: TaskStatus) => void
  toggleToday: (task: TaskWithRefs) => void
  /** `stuck` opens the picker from a stuck action, with why a day helps. */
  schedule: (task: TaskWithRefs, stuck?: boolean) => void
  setRank: (task: TaskWithRefs, rank: string) => void
}

function BoardTaskRow({ data, actions }: { data: TaskRowData; actions: RefObject<RowActions> }) {
  const { task, planDay, upRank, downRank } = data
  return (
    <TaskRow
      task={task}
      canWrite={data.canWrite}
      showSpaceTag={data.showSpaceTag}
      onOpen={() => actions.current.open(task)}
      onMove={(next) => actions.current.move(task, next)}
      media={data.media}
      onComplete={data.canWrite ? () => actions.current.move(task, 'done') : undefined}
      onToday={planDay !== null}
      todayLabel={planDay ? planDayLabel(planDay) : undefined}
      onToggleToday={() => actions.current.toggleToday(task)}
      onScheduleToday={() => actions.current.schedule(task)}
      onPlanStuck={() => actions.current.schedule(task, true)}
      onMoveUp={upRank ? () => actions.current.setRank(task, upRank) : undefined}
      onMoveDown={downRank ? () => actions.current.setRank(task, downRank) : undefined}
    />
  )
}

const chipLayout = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.xs + 1,
  paddingHorizontal: spacing.md,
  paddingVertical: spacing.xs + 2,
  borderWidth: 1,
} as const

function chipStyle(colors: Palette, on: boolean) {
  return {
    background: on ? colors.brandSoft : colors.surfaceAlt,
    borderColor: on ? colors.brandSoft : colors.hairline,
    cornerRadius: radii.pill,
  }
}

const iconButton = { padding: spacing.xs } as const

const fabLayout = {
  position: 'absolute',
  width: 58,
  height: 58,
  alignItems: 'center',
  justifyContent: 'center',
} as const

function SpaceBoard({ onOpenDrawer }: { onOpenDrawer: () => void }) {
  const colors = useColors()
  const nav = useNav()
  const insets = useSafeAreaInsets()
  const isWide = useIsWide()
  const collapse = useCollapsingHeader(insets.top, 112)
  const { selectedSpaceId } = useSelectedSpace()
  const { data: spaces = NO_SPACES } = useSpaces()

  const isMine = selectedSpaceId === MINE_VIEW_ID
  const currentSpace = spaces.find((s) => s.id === selectedSpaceId)
  const writable = isMine ? true : canWrite(currentSpace?.role)
  const canWriteTask = (spaceId: string) => canWrite(spaces.find((s) => s.id === spaceId)?.role)
  // Mine is every assignment across circles, not one list the user owns.
  // Reorder follows the same owner/admin check as circle settings and invites.
  // The personal circle is a real space, so its owner still gets the button.
  const canReorderTask = (spaceId: string) => canManage(spaces.find((s) => s.id === spaceId)?.role)
  const canReorderList = !isWide && !isMine && canReorderTask(selectedSpaceId)

  const { data: tasks = NO_TASKS, isLoading, isError, refetch, isRefetching } = useTasks(selectedSpaceId)
  const { data: roster = NO_ROSTER } = useRoster(isMine ? MINE_VIEW_ID : selectedSpaceId)
  const {
    data: projects = NO_PROJECTS,
    isLoading: projectsLoading,
    isError: projectsError,
    refetch: refetchProjects,
    isRefetching: projectsRefetching,
  } = useProjects(isMine ? 'all' : selectedSpaceId)
  const {
    data: notes = NO_NOTES,
    isLoading: notesLoading,
    isError: notesError,
    refetch: refetchNotes,
    isRefetching: notesRefetching,
  } = useNotes(isMine ? 'all' : selectedSpaceId)
  const createNote = useCreateNote(selectedSpaceId)
  const selection = useSelection()
  useAndroidBack(selection.active, selection.exit)
  const [reordering, setReordering] = useState(false)
  const reorderActive = reordering && canReorderList && !selection.active
  const moveStatus = useMoveTaskStatus()
  const updateRank = useUpdateTaskRank()
  const { data: todayLinks = NO_LINKS } = useTodayTaskLinks()
  const toggleToday = useToggleTodayTask()
  const { data: laterDays = NO_PLANS } = useScheduledTaskDays()
  const scheduleDay = useScheduleTaskOnDay()
  const unschedule = useUnscheduleTask()
  // The action whose Today chip was held, while its day sheet is open.
  const [scheduling, setScheduling] = useState<TaskWithRefs | null>(null)
  const [schedulingStuck, setSchedulingStuck] = useState(false)

  const [boardTab, setBoardTab] = useState<'actions' | 'projects' | 'notes'>('actions')
  const [menuOpen, setMenuOpen] = useState(false)
  const [mineMenuOpen, setMineMenuOpen] = useState(false)
  const [projectFormOpen, setProjectFormOpen] = useState(false)
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [assigneeFilter, setAssigneeFilter] = useState<Set<string>>(new Set())
  const [showFilter, setShowFilter] = useState(false)
  const [filterSpaceId, setFilterSpaceId] = useState(selectedSpaceId)
  if (filterSpaceId !== selectedSpaceId) {
    setFilterSpaceId(selectedSpaceId)
    setAssigneeFilter(new Set())
    setShowFilter(false)
    setBoardTab('actions')
    setMenuOpen(false)
    setMineMenuOpen(false)
    setProjectFormOpen(false)
    setScheduling(null)
  }

  const visibleTasks = useMemo(() => {
    const byCircle = isMine && excluded.size ? tasks.filter((t) => !excluded.has(t.space_id)) : tasks
    const byAssignee = isMine
      ? byCircle
      : byCircle.filter((task) =>
          taskMatchesAssigneeFilter(
            task.assignees.map((person) => person.id),
            assigneeFilter,
          ),
        )
    return sortTasksByUrgency(byAssignee)
  }, [tasks, isMine, excluded, assigneeFilter])
  const mediaTaskIds = useMemo(() => visibleTasks.map((task) => task.id), [visibleTasks])
  const { data: mediaByTask } = useTaskMediaForTasks(mediaTaskIds)

  const openActions = useMemo(() => visibleTasks.filter((task) => task.status !== 'done'), [visibleTasks])

  const showingProjects = !isMine && boardTab === 'projects'
  const showingNotes = !isMine && boardTab === 'notes'
  const showingAlt = showingProjects || showingNotes
  const items = openActions
  // Reordering by hand is about the order you chose, so the list being
  // reordered shows rank order rather than the urgency order the board reads
  // in. A move between two rows then writes the rank it looks like it should.
  const reorderItems = useMemo(() => sortTasksByRank(items), [items])

  // Per-project progress and who is assigned, from the circle's whole task list.
  const projectStats = useMemo(() => {
    const map: Record<string, ProjectStat> = {}
    for (const task of tasks) {
      if (!task.project_id) continue
      const stat = map[task.project_id] ?? { done: 0, total: 0, assignees: [] }
      stat.total += 1
      if (task.status === 'done') stat.done += 1
      for (const person of task.assignees) {
        if (!stat.assignees.some((p) => p.id === person.id)) stat.assignees.push(person)
      }
      map[task.project_id] = stat
    }
    return map
  }, [tasks])
  // The wide board shows done tasks too, so Select all reaches them.
  const selectableIds = (isWide && isMine ? visibleTasks : items)
    .filter((task) => canWriteTask(task.space_id))
    .map((task) => task.id)

  function openCreate() {
    hapticLight()
    if (showingNotes) {
      createNote.mutate(undefined, {
        onSuccess: (note) => nav.push('Note', { id: note.id }),
        onError: () => Toast.show({ type: 'error', text1: 'Couldn’t create that note' }),
      })
      return
    }
    if (showingProjects) {
      setProjectFormOpen(true)
      return
    }
    nav.push('TaskNew', isMine ? undefined : { spaceId: selectedSpaceId })
  }

  function selectBoardTab(next: 'actions' | 'projects' | 'notes') {
    if (next === boardTab) return
    hapticLight()
    selection.exit()
    setReordering(false)
    setBoardTab(next)
  }

  function toggleReorder() {
    if (!reordering && !canReorderList) return
    hapticLight()
    if (!reordering) selection.exit()
    setReordering((on) => !on)
  }

  /** Where an action sits on the planner: today's line, else the nearest later day. */
  function planFor(taskId: string): { itemId: string; day: string } | null {
    const todayItemId = todayLinks[taskId]
    if (todayItemId) return { itemId: todayItemId, day: localToday() }
    return laterDays[taskId] ?? null
  }

  function planError(error: unknown) {
    Toast.show({
      type: 'error',
      text1: 'Couldn’t change that day',
      text2: error instanceof Error ? error.message : 'Try again.',
    })
  }

  function pickDay(day: string) {
    const task = scheduling
    setScheduling(null)
    if (!task) return
    const plan = planFor(task.id)
    if (plan?.day === day || plan?.itemId === 'pending') return
    scheduleDay.mutate({ taskId: task.id, day, replaceItemId: plan?.itemId }, { onError: planError })
  }

  function removePlan(task: TaskWithRefs) {
    const plan = planFor(task.id)
    if (!plan || plan.itemId === 'pending') return
    if (plan.day === localToday()) {
      toggleToday.mutate({ task, itemId: plan.itemId }, { onError: planError })
      return
    }
    unschedule.mutate({ taskId: task.id, itemId: plan.itemId }, { onError: planError })
  }

  // The list renders its rows outside this render. Each row gets plain data,
  // rebuilt below when something it shows changes, and calls back through
  // this ref.
  const rowActions: RowActions = {
    open: (task) => nav.push('Task', { id: task.id }),
    move: (task, status) => moveStatus.mutate({ id: task.id, status }),
    toggleToday: (task) =>
      planFor(task.id) ? removePlan(task) : toggleToday.mutate({ task, itemId: undefined }),
    schedule: (task, stuck = false) => {
      hapticLight()
      setSchedulingStuck(stuck)
      setScheduling(task)
    },
    setRank: (task, rank) => updateRank.mutate({ id: task.id, rank }),
  }
  const rowActionsRef = useRef(rowActions)
  rowActionsRef.current = rowActions

  const renderers = useMemo<ListRenderers<BoardRows>>(
    () => ({
      task: ({ item }) => <BoardTaskRow data={item.data} actions={rowActionsRef} />,
      empty: ({ item }) => (
        <View layout={{ paddingVertical: spacing.xxl }}>
          <EmptyState icon={item.data.icon} title={item.data.title} body={item.data.body} />
        </View>
      ),
    }),
    [],
  )

  const source = useMemo(
    () =>
      new ListDataSource<BoardRows>({
        isContentEqualByType: {
          task: ({ data: a }, { data: b }) =>
            a.task === b.task &&
            a.canWrite === b.canWrite &&
            a.showSpaceTag === b.showSpaceTag &&
            a.media === b.media &&
            a.planDay === b.planDay &&
            a.upRank === b.upRank &&
            a.downRank === b.downRank,
          empty: ({ data: a }, { data: b }) => a.icon === b.icon && a.title === b.title && a.body === b.body,
        },
      }),
    [],
  )
  useEffect(() => () => source.release(), [source])

  // What an empty list says. Nothing while the first load is running.
  const emptyCopy: EmptyCopy | null = isLoading ? null : isError ? LOAD_ERROR : (isMine ? MINE_EMPTY : EMPTY_COPY).todo
  const listEmpty = emptyCopy ? <EmptyState icon={emptyCopy.icon} title={emptyCopy.title} body={emptyCopy.body} /> : null

  const selecting = selection.active
  const rows = useMemo<ListItem<BoardRows>[]>(() => {
    if (items.length === 0) return emptyCopy ? [{ type: 'empty', key: 'empty', data: emptyCopy }] : []
    const today = localToday()
    return items.map((task) => {
      const role = spaces.find((s) => s.id === task.space_id)?.role
      const rowWritable = isMine ? canWrite(role) : writable
      const reorderable = canManage(role) && !selecting
      const planDay = todayLinks[task.id] ? today : (laterDays[task.id]?.day ?? null)
      return {
        type: 'task',
        key: task.id,
        data: {
          task,
          canWrite: rowWritable,
          showSpaceTag: isMine,
          media: mediaByTask?.[task.id],
          planDay,
          upRank: reorderable ? rankAfterStepUp(task.id, items) : null,
          downRank: reorderable ? rankAfterStepDown(task.id, items) : null,
        },
      }
    })
  }, [items, emptyCopy, isMine, writable, spaces, selecting, todayLinks, laterDays, mediaByTask])
  useEffect(() => {
    source.replaceData(rows)
  }, [source, rows])

  // Stable, so the native refresh control is not reconfigured on every render.
  const onRefresh = useCallback(() => void refetch(), [refetch])
  // The phone header floats over the list and hides on the way down.
  const collapsible = !selection.active && !isWide
  const refreshOffset = collapsible ? collapse.contentOffset : undefined
  const refreshControl = { refreshing: isRefetching, onRefresh, tintColor: colors.brand, progressViewOffset: refreshOffset }
  const listPadding = collapsible ? { ...LIST_PADDING, top: collapse.contentOffset + spacing.sm } : LIST_PADDING
  const reorderPadding = collapsible
    ? { ...REORDER_PADDING, top: collapse.contentOffset + REORDER_PADDING.top }
    : REORDER_PADDING
  const onRefreshProjects = useCallback(() => void refetchProjects(), [refetchProjects])
  const onRefreshNotes = useCallback(() => void refetchNotes(), [refetchNotes])

  const headerBody = (
    <>
      <View
        layout={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          gap: spacing.sm,
          // Match the Kanban board's horizontal padding so the title and
          // actions line up with the first and last columns.
          ...(isWide ? { paddingHorizontal: spacing.xl, paddingTop: spacing.lg } : null),
        }}
      >
        {!isWide ? (
          <Pressable onPress={onOpenDrawer} layout={iconButton}>
            <Icon name="menu" size={26} color={colors.ink} />
          </Pressable>
        ) : null}

        <View layout={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {!isMine && currentSpace ? <AccentDot color={currentSpace.color} size={12} /> : null}
          <View layout={{ flex: 1 }}>
            <Text variant="screenTitle" numberOfLines={1}>
              {isMine ? 'My Actions' : (currentSpace?.name ?? 'Circle')}
            </Text>
            {isMine ? (
              <Text variant="meta" color={colors.inkFaint} numberOfLines={1}>
                Everything assigned to you
              </Text>
            ) : null}
          </View>
        </View>

        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {isMine ? (
            <>
              <Pressable
                onPress={() => {
                  hapticLight()
                  setShowFilter((v) => !v)
                }}
                layout={iconButton}
              >
                <Icon name={excluded.size ? 'funnel' : 'funnel-outline'} size={22} color={colors.ink} />
              </Pressable>
              <Pressable
                onPress={() => {
                  hapticLight()
                  setMineMenuOpen(true)
                }}
                layout={iconButton}
              >
                <Icon name="settings-outline" size={22} color={colors.ink} />
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={() => {
                hapticLight()
                setMenuOpen(true)
              }}
              layout={iconButton}
            >
              <Icon name="settings-outline" size={22} color={colors.ink} />
            </Pressable>
          )}
        </View>
      </View>

      {isMine ? null : (
        <View layout={{ flexDirection: 'row', alignItems: 'center' }}>
          <View layout={{ flex: 1 }}>
            <SegmentTabs
              options={[
                { key: 'actions' as const, label: 'Actions', count: openActions.length },
                { key: 'projects' as const, label: 'Projects', count: projects.length },
                { key: 'notes' as const, label: 'Notes', count: notes.length },
              ]}
              value={boardTab}
              onChange={selectBoardTab}
            />
          </View>
          {showingAlt ? null : (
            <Pressable
              onPress={() => {
                hapticLight()
                setShowFilter((value) => !value)
              }}
              layout={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}
            >
              <Icon name={assigneeFilter.size ? 'funnel' : 'funnel-outline'} size={20} color={colors.ink} />
            </Pressable>
          )}
        </View>
      )}

      {isMine && showFilter ? (
        <View
          layout={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.sm,
          }}
        >
          {spaces.map((s) => {
            const on = !excluded.has(s.id)
            return (
              <Pressable
                key={s.id}
                onPress={() => {
                  hapticLight()
                  setExcluded((prev) => {
                    const nextSet = new Set(prev)
                    if (nextSet.has(s.id)) nextSet.delete(s.id)
                    else nextSet.add(s.id)
                    return nextSet
                  })
                }}
                layout={chipLayout}
                style={chipStyle(colors, on)}
              >
                <AccentDot color={s.color} size={8} />
                <Text variant="meta" color={on ? colors.brandDeep : colors.inkFaint}>
                  {s.name}
                </Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}

      {!isMine && showFilter ? (
        <View
          layout={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.sm,
          }}
        >
          <Text variant="meta" color={colors.inkFaint} layout={{ width: '100%' }}>
            Pick people to show only their tasks. Leave them all off to show everyone.
          </Text>
          <Pressable
            onPress={() => {
              hapticLight()
              setAssigneeFilter((prev) => {
                const next = new Set(prev)
                if (next.has(UNASSIGNED_FILTER)) next.delete(UNASSIGNED_FILTER)
                else next.add(UNASSIGNED_FILTER)
                return next
              })
            }}
            layout={chipLayout}
            style={chipStyle(colors, assigneeFilter.has(UNASSIGNED_FILTER))}
          >
            <Text variant="meta" color={assigneeFilter.has(UNASSIGNED_FILTER) ? colors.brandDeep : colors.inkFaint}>
              Unassigned
            </Text>
          </Pressable>
          {roster.map((member) => {
            const on = assigneeFilter.has(member.user_id)
            const label = member.profile?.display_name ?? 'Member'
            return (
              <Pressable
                key={member.user_id}
                onPress={() => {
                  hapticLight()
                  setAssigneeFilter((prev) => {
                    const next = new Set(prev)
                    if (next.has(member.user_id)) next.delete(member.user_id)
                    else next.add(member.user_id)
                    return next
                  })
                }}
                layout={chipLayout}
                style={chipStyle(colors, on)}
              >
                <Text variant="meta" color={on ? colors.brandDeep : colors.inkFaint}>
                  {label}
                  {member.is_agent ? ' · Agent' : ''}
                </Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}
    </>
  )

  return (
    <View
      layout={{ flex: 1, paddingTop: isWide || selection.active ? insets.top : 0 }}
      style={{ background: colors.paper }}
    >
      {selection.active ? (
        <SelectionHeader listIds={selectableIds} wide={isWide} />
      ) : isWide ? (
        headerBody
      ) : null}

      {isWide && isMine ? (
        <KanbanBoard
          tasks={visibleTasks}
          showSpaceTag={isMine}
          onOpen={(id) => nav.push('Task', { id })}
          onMove={(id, next, position) => moveStatus.mutate({ id, status: next, position })}
          canWriteTask={canWriteTask}
          mediaByTaskId={mediaByTask}
        />
      ) : showingNotes ? (
        <NotesPane
          notes={notes}
          isLoading={notesLoading}
          isError={notesError}
          refreshing={notesRefetching}
          onRefresh={onRefreshNotes}
          onOpen={(note) => nav.push('Note', { id: note.id })}
          contentPadding={listPadding}
          onScroll={collapsible ? collapse.onScroll : undefined}
          refreshOffset={refreshOffset}
        />
      ) : showingProjects ? (
        <ProjectsPane
          projects={projects}
          stats={projectStats}
          isLoading={projectsLoading}
          isError={projectsError}
          refreshing={projectsRefetching}
          onRefresh={onRefreshProjects}
          onOpen={(project) => nav.push('Project', { id: selectedSpaceId, projectId: project.id })}
          contentPadding={listPadding}
          onScroll={collapsible ? collapse.onScroll : undefined}
          refreshOffset={refreshOffset}
        />
      ) : reorderActive ? (
        <TaskReorderList
          tasks={reorderItems}
          canDragTask={(task) => canReorderTask(task.space_id)}
          onCommitRank={(id, rank) => {
            const task = reorderItems.find((item) => item.id === id)
            if (!task || !canReorderTask(task.space_id)) return
            updateRank.mutate({ id, rank })
          }}
          contentPadding={reorderPadding}
          ListEmptyComponent={listEmpty}
          refreshing={isRefetching}
          onRefresh={onRefresh}
          refreshOffset={refreshOffset}
          onScroll={collapsible ? collapse.onScroll : undefined}
        />
      ) : (
        <List
          dataSource={source}
          renderers={renderers}
          estimatedItemSize={96}
          contentPadding={listPadding}
          refreshControl={refreshControl}
          onScroll={collapsible ? collapse.onScroll : undefined}
          showsVerticalScrollIndicator={false}
          layout={{ flex: 1 }}
        />
      )}

      {collapsible ? (
        // After the lists, so it draws over the rows it slides away from.
        <CollapsingScreenHeader topInset={insets.top} collapse={collapse}>
          {headerBody}
        </CollapsingScreenHeader>
      ) : null}

      <SelectionActionBar tasks={tasks} projects={isMine || showingAlt ? [] : projects} />

      <ScheduleDaySheet
        title={scheduling?.title ?? null}
        currentDay={scheduling ? (planFor(scheduling.id)?.day ?? null) : null}
        stuckTaskId={scheduling && schedulingStuck ? scheduling.id : null}
        onPick={pickDay}
        onRemove={() => {
          const task = scheduling
          setScheduling(null)
          if (task) removePlan(task)
        }}
        onClose={() => setScheduling(null)}
      />

      {canReorderList && !selection.active && !showingAlt ? (
        <Pressable
          onPress={toggleReorder}
          layout={{ ...fabLayout, left: spacing.lg, bottom: insets.bottom + spacing.lg }}
          style={{
            background: reorderActive ? colors.brandDeep : colors.brand,
            cornerRadius: 29,
            boxShadow: floatingShadow,
          }}
        >
          <Icon name={reorderActive ? 'checkmark' : 'swap-vertical'} size={30} color={colors.onBrand} />
        </Pressable>
      ) : null}

      {writable && !selection.active && !reorderActive ? (
        <Pressable
          onPress={openCreate}
          layout={{ ...fabLayout, right: spacing.lg, bottom: insets.bottom + spacing.lg }}
          style={{ background: colors.brand, cornerRadius: 29, boxShadow: floatingShadow }}
        >
          <Icon name="add" size={30} color={colors.onBrand} />
        </Pressable>
      ) : null}

      {isMine ? (
        <MineMenuSheet visible={mineMenuOpen} onClose={() => setMineMenuOpen(false)} />
      ) : (
        <>
          <CircleMenuSheet visible={menuOpen} spaceId={selectedSpaceId} onClose={() => setMenuOpen(false)} />
          <ProjectFormSheet
            visible={projectFormOpen}
            spaceId={selectedSpaceId}
            onClose={() => setProjectFormOpen(false)}
          />
        </>
      )}
    </View>
  )
}
