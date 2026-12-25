import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleMenuSheet } from '@/components/CircleMenuSheet';
import { CollapsingScreenHeader, useCollapsingHeader } from '@/components/CollapsingHeader';
import { CircleBoard } from '@/components/desk/CircleBoard';
import { DeskViewToggle } from '@/components/desk/DeskViewToggle';
import { PeopleView } from '@/components/desk/PeopleView';
import { TaskPanelOverlay } from '@/components/desk/TaskSidePanel';
import { MineMenuSheet } from '@/components/MineMenuSheet';
import { GoalsPane } from '@/components/GoalsPane';
import { NotesPane } from '@/components/NotesPane';
import { TodayView } from '@/components/TodayView';
import { ProjectFormSheet } from '@/components/ProjectFormSheet';
import { ProjectsPane, type ProjectStat } from '@/components/ProjectsPane';
import { planDayLabel, ScheduleDaySheet } from '@/components/ScheduleDaySheet';
import { SelectionActionBar, SelectionHeader } from '@/components/SelectionChrome';
import { SegmentTabs } from '@/components/StatusSegmented';
import { TaskReorderList } from '@/components/TaskReorderList';
import { TaskRow } from '@/components/TaskRow';
import { EmptyState } from '@/components/ui/EmptyState';
import { AccentDot } from '@/components/ui/Indicators';
import { Text } from '@/components/ui/Text';
import { useTaskMediaForTasks } from '@/data/attachments';
import { useRoster } from '@/data/members';
import { useCreateNote, useNotes } from '@/data/notes';
import { useProjects } from '@/data/projects';
import { useMoveTaskStatus, useTasks, useUpdateTask, useUpdateTaskRank } from '@/data/tasks';
import { useCircleGoals } from '@/data/goals';
import { useProfile } from '@/data/profile';
import {
  useScheduledTaskDays,
  useScheduleTaskOnDay,
  useTodayTaskLinks,
  useToggleTodayTask,
  useUnscheduleTask,
} from '@/data/today';
import { useSpaces } from '@/data/spaces';
import { useDeskView } from '@/hooks/useDeskView';
import { useIsWide } from '@/hooks/useIsWide';
import { taskMatchesAssigneeFilter, UNASSIGNED_FILTER } from '@/lib/assignees';
import { sortTasksByRank, sortTasksByUrgency } from '@/lib/board';
import { deskViewFor, type DeskMember, MINE_DESK_VIEWS } from '@/lib/desk';
import { rankAfterStepDown, rankAfterStepUp } from '@/lib/rank';
import { hapticLight } from '@/lib/haptics';
import { MINE_VIEW_ID } from '@/lib/mine';
import { localToday, TODAY_VIEW_ID } from '@/lib/today';
import {
  canManage,
  canWrite,
  type ListStatus,
  type TaskStatus,
  type TaskWithRefs,
} from '@/lib/types';
import { useSelectedSpace } from '@/providers/SpaceProvider';
import { SelectionProvider, useSelection } from '@/providers/SelectionProvider';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

// A render error on the board shows a retry screen instead of closing the app.
export { ErrorBoundary } from 'expo-router';

type BoardTab = 'actions' | 'projects' | 'notes' | 'goals';

const EMPTY_COPY: Record<ListStatus, { title: string; body: string }> = {
  todo: { title: 'All clear', body: 'Nothing to do right now. Tap the plus to add the next thing.' },
  done: { title: 'Nothing done yet', body: 'Finished tasks land here. A good place to see what got carried.' },
};

export default function Board() {
  const { selectedSpaceId } = useSelectedSpace();

  if (selectedSpaceId === TODAY_VIEW_ID) return <TodayView />;

  return (
    <SelectionProvider key={selectedSpaceId}>
      <SpaceBoard />
    </SelectionProvider>
  );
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
};

function SpaceBoard() {
  const navigation = useNavigation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isWide = useIsWide();
  const { selectedSpaceId } = useSelectedSpace();
  const { data: spaces = [] } = useSpaces();

  const isMine = selectedSpaceId === MINE_VIEW_ID;
  const currentSpace = spaces.find((s) => s.id === selectedSpaceId);
  const writable = isMine ? true : canWrite(currentSpace?.role);
  const canWriteTask = (spaceId: string) => canWrite(spaces.find((s) => s.id === spaceId)?.role);
  // Mine is every assignment across circles, not one list the user owns.
  // Reorder follows the same owner/admin check as circle settings and invites.
  // The personal circle is a real space, so its owner still gets the button.
  const canReorderTask = (spaceId: string) => canManage(spaces.find((s) => s.id === spaceId)?.role);
  const canReorderList = !isWide && !isMine && canReorderTask(selectedSpaceId);

  const { data: tasks = [], isLoading, isError, refetch, isRefetching } = useTasks(selectedSpaceId);
  const { data: roster = [] } = useRoster(isMine ? MINE_VIEW_ID : selectedSpaceId);
  const {
    data: projects = [],
    isLoading: projectsLoading,
    isError: projectsError,
    refetch: refetchProjects,
    isRefetching: projectsRefetching,
  } = useProjects(isMine ? 'all' : selectedSpaceId);
  const {
    data: notes = [],
    isLoading: notesLoading,
    isError: notesError,
    refetch: refetchNotes,
    isRefetching: notesRefetching,
  } = useNotes(isMine ? 'all' : selectedSpaceId);
  const createNote = useCreateNote(selectedSpaceId);
  const selection = useSelection();
  const [reordering, setReordering] = useState(false);
  const reorderActive = reordering && canReorderList && !selection.active;
  const collapse = useCollapsingHeader(insets.top, 112);
  const moveStatus = useMoveTaskStatus();
  const updateRank = useUpdateTaskRank();
  const updateTask = useUpdateTask();
  const { data: todayLinks = {} } = useTodayTaskLinks();
  const toggleToday = useToggleTodayTask();
  const { data: laterDays = {} } = useScheduledTaskDays();
  const scheduleDay = useScheduleTaskOnDay();
  const unschedule = useUnscheduleTask();
  // The action whose Today chip was held, while its day sheet is open.
  const [scheduling, setScheduling] = useState<TaskWithRefs | null>(null);

  const [boardTab, setBoardTab] = useState<BoardTab>('actions');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mineMenuOpen, setMineMenuOpen] = useState(false);
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [assigneeFilter, setAssigneeFilter] = useState<Set<string>>(new Set());
  const [showFilter, setShowFilter] = useState(false);
  const [deskView, setDeskView] = useDeskView();
  // Wide screens open a task beside the board instead of on its own page.
  const [panelTaskId, setPanelTaskId] = useState<string | null>(null);
  const [panelProjectId, setPanelProjectId] = useState<string | null>(null);
  const [filterSpaceId, setFilterSpaceId] = useState(selectedSpaceId);
  if (filterSpaceId !== selectedSpaceId) {
    setFilterSpaceId(selectedSpaceId);
    setAssigneeFilter(new Set());
    setShowFilter(false);
    setBoardTab('actions');
    setMenuOpen(false);
    setMineMenuOpen(false);
    setProjectFormOpen(false);
    setScheduling(null);
    setPanelTaskId(null);
    setPanelProjectId(null);
  }

  const visibleTasks = useMemo(() => {
    const byCircle =
      isMine && excluded.size ? tasks.filter((t) => !excluded.has(t.space_id)) : tasks;
    // Desktop has no assignee filter (the People view covers it), so it shows everyone.
    const byAssignee = isMine || isWide
      ? byCircle
      : byCircle.filter((task) =>
          taskMatchesAssigneeFilter(
            task.assignees.map((person) => person.id),
            assigneeFilter,
          ),
        );
    return sortTasksByUrgency(byAssignee);
  }, [tasks, isMine, isWide, excluded, assigneeFilter]);
  const mediaTaskIds = useMemo(() => visibleTasks.map((task) => task.id), [visibleTasks]);
  const { data: mediaByTask } = useTaskMediaForTasks(mediaTaskIds);

  const openActions = visibleTasks.filter((task) => task.status !== 'done');

  // Goals (beta) is a circle tab after Projects. Neither is a task view, so
  // "showingProjects" covers both: no desk views, filter or reorder there.
  const { data: profile } = useProfile();
  const goalsEnabled = !isMine && profile?.goals_enabled === true;
  const { data: circleGoals = [] } = useCircleGoals(selectedSpaceId, goalsEnabled);
  const showingGoals = goalsEnabled && boardTab === 'goals';
  const showingNotes = !isMine && boardTab === 'notes';
  const showingProjects = !isMine && (boardTab === 'projects' || showingGoals || showingNotes);
  const items = openActions;
  // Reordering by hand is about the order you chose, so the list being dragged
  // shows rank order rather than the urgency order the board reads in. A drop
  // between two rows then writes the rank it looks like it should.
  const reorderItems = useMemo(() => sortTasksByRank(items), [items]);

  // Per-project progress and who is assigned, from the circle's whole task list.
  const projectStats = useMemo(() => {
    const map: Record<string, ProjectStat> = {};
    for (const task of tasks) {
      if (!task.project_id) continue;
      const stat = map[task.project_id] ?? { done: 0, total: 0, assignees: [] };
      stat.total += 1;
      if (task.status === 'done') stat.done += 1;
      for (const person of task.assignees) {
        if (!stat.assignees.some((p) => p.id === person.id)) stat.assignees.push(person);
      }
      map[task.project_id] = stat;
    }
    return map;
  }, [tasks]);
  // Desktop management views: Board, List or People, for a circle's actions.
  // My Actions gets the same Board / List columns; People is circle-only.
  const deskMode = isWide && !showingProjects;
  const view = deskMode ? deskViewFor(deskView, isMine) : 'list';
  const agentIds = useMemo(
    () => new Set(roster.filter((member) => member.is_agent).map((member) => member.user_id)),
    [roster],
  );
  const deskMembers = useMemo<DeskMember[]>(
    () =>
      roster.map((member) => ({
        userId: member.user_id,
        name: member.profile?.display_name ?? 'Member',
        avatarUrl: member.profile?.avatar_url ?? null,
        isAgent: member.is_agent,
      })),
    [roster],
  );

  const closePanel = useCallback(() => {
    setPanelTaskId(null);
    setPanelProjectId(null);
  }, []);

  function openTask(id: string) {
    if (isWide) {
      setPanelTaskId(id);
      return;
    }
    router.push(`/task/${id}` as never);
  }

  /** A People-view drop: reassign, then set the shared rank the drop asked for. */
  function dropPerson(id: string, assigneeIds: string[] | null, rank: string | null) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const setRank = () => {
      if (rank && canReorderTask(task.space_id)) {
        updateRank.mutate(
          { id, rank },
          {
            onError: (error) =>
              Toast.show({
                type: 'error',
                text1: 'Couldn’t reorder that action',
                text2: error instanceof Error ? error.message : 'Try again.',
              }),
          },
        );
      }
    };
    if (assigneeIds === null) {
      setRank();
      return;
    }
    updateTask.mutate(
      { id, assignee_ids: assigneeIds },
      {
        onSuccess: setRank,
        onError: (error) =>
          Toast.show({
            type: 'error',
            text1: 'Couldn’t reassign that action',
            text2: error instanceof Error ? error.message : 'Try again.',
          }),
      },
    );
  }

  function changeStatus(id: string, status: TaskStatus) {
    moveStatus.mutate(
      { id, status },
      {
        onError: (error) =>
          Toast.show({
            type: 'error',
            text1: 'Couldn’t move that action',
            text2: error instanceof Error ? error.message : 'Try again.',
          }),
      },
    );
  }

  /** A board drop: change column, then set the shared rank the drop position asked for. */
  function dropTask(id: string, status: TaskStatus, rank: string | null) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const setRank = () => {
      if (rank && canReorderTask(task.space_id)) {
        updateRank.mutate(
          { id, rank },
          {
            onError: (error) =>
              Toast.show({
                type: 'error',
                text1: 'Couldn’t reorder that action',
                text2: error instanceof Error ? error.message : 'Try again.',
              }),
          },
        );
      }
    };
    if (task.status === status) {
      setRank();
      return;
    }
    moveStatus.mutate(
      { id, status },
      {
        onSuccess: setRank,
        onError: (error) =>
          Toast.show({
            type: 'error',
            text1: 'Couldn’t move that action',
            text2: error instanceof Error ? error.message : 'Try again.',
          }),
      },
    );
  }

  const selectableIds = (isWide && isMine ? visibleTasks : items)
    .filter((task) => canWriteTask(task.space_id))
    .map((task) => task.id);

  function openCreate() {
    hapticLight();
    if (showingGoals) {
      router.push(`/goal-new?spaceId=${encodeURIComponent(selectedSpaceId)}` as never);
      return;
    }
    if (showingNotes) {
      createNote.mutate(undefined, {
        onSuccess: (note) => router.push(`/note/${note.id}` as never),
        onError: () => Toast.show({ type: 'error', text1: 'Couldn’t create that note' }),
      });
      return;
    }
    if (showingProjects) {
      setProjectFormOpen(true);
      return;
    }
    const params = new URLSearchParams({ status: 'todo' });
    if (!isMine) params.set('spaceId', selectedSpaceId);
    router.push(`/task-new?${params.toString()}` as never);
  }

  function selectBoardTab(next: BoardTab) {
    if (next === boardTab) return;
    hapticLight();
    selection.exit();
    setReordering(false);
    setBoardTab(next);
  }

  function toggleReorder() {
    if (!reordering && !canReorderList) return;
    hapticLight();
    if (!reordering) selection.exit();
    setReordering((on) => !on);
  }

  /** Where an action sits on the planner: today's line, else the nearest later day. */
  function planFor(taskId: string): { itemId: string; day: string } | null {
    const todayItemId = todayLinks[taskId];
    if (todayItemId) return { itemId: todayItemId, day: localToday() };
    return laterDays[taskId] ?? null;
  }

  function planError(error: unknown) {
    Toast.show({
      type: 'error',
      text1: 'Couldn’t change that day',
      text2: error instanceof Error ? error.message : 'Try again.',
    });
  }

  function pickDay(day: string) {
    const task = scheduling;
    setScheduling(null);
    if (!task) return;
    const plan = planFor(task.id);
    if (plan?.day === day || plan?.itemId === 'pending') return;
    scheduleDay.mutate(
      { taskId: task.id, day, replaceItemId: plan?.itemId },
      { onError: planError },
    );
  }

  function removePlan(task: TaskWithRefs) {
    const plan = planFor(task.id);
    if (!plan || plan.itemId === 'pending') return;
    if (plan.day === localToday()) {
      toggleToday.mutate({ task, itemId: plan.itemId }, { onError: planError });
      return;
    }
    unschedule.mutate({ taskId: task.id, itemId: plan.itemId }, { onError: planError });
  }

  function renderItem({ item }: { item: TaskWithRefs }) {
    const rowWritable = isMine ? canWrite(spaces.find((s) => s.id === item.space_id)?.role) : writable;
    const reorderable = canReorderTask(item.space_id) && !selection.active;
    const upRank = reorderable ? rankAfterStepUp(item.id, items) : null;
    const downRank = reorderable ? rankAfterStepDown(item.id, items) : null;
    const plan = planFor(item.id);
    return (
      <TaskRow
        task={item}
        canWrite={rowWritable}
        showSpaceTag={isMine}
        onOpen={() => openTask(item.id)}
        onMove={(next) => moveStatus.mutate({ id: item.id, status: next })}
        media={mediaByTask?.[item.id]}
        onComplete={
          rowWritable ? () => moveStatus.mutate({ id: item.id, status: 'done' }) : undefined
        }
        onToday={plan !== null}
        todayLabel={plan ? planDayLabel(plan.day) : undefined}
        onToggleToday={() =>
          plan ? removePlan(item) : toggleToday.mutate({ task: item, itemId: undefined })
        }
        onScheduleToday={() => {
          hapticLight();
          setScheduling(item);
        }}
        onMoveUp={upRank ? () => updateRank.mutate({ id: item.id, rank: upRank }) : undefined}
        onMoveDown={
          downRank ? () => updateRank.mutate({ id: item.id, rank: downRank }) : undefined
        }
      />
    );
  }

  const headerBody = (
    <>
      <View style={[styles.header, isWide && styles.headerWide]}>
        {!isWide ? (
          <Pressable
            onPress={() => (navigation as unknown as { openDrawer: () => void }).openDrawer()}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Open circles"
            style={styles.iconBtn}
          >
            <Ionicons name="menu" size={26} color={colors.ink} />
          </Pressable>
        ) : null}

        <View style={styles.titleWrap}>
          {!isMine && currentSpace ? <AccentDot color={currentSpace.color} size={12} /> : null}
          <View style={styles.titleText}>
            <Text variant="screenTitle" numberOfLines={1}>
              {isMine ? 'My Actions' : currentSpace?.name ?? 'Circle'}
            </Text>
            {isMine ? (
              <Text variant="meta" color={colors.inkFaint} numberOfLines={1}>
                Everything assigned to you
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.headerActions}>
          {isMine ? (
            <>
              {deskMode ? (
                <DeskViewToggle value={view} onChange={setDeskView} views={MINE_DESK_VIEWS} />
              ) : null}
              <Pressable
                onPress={() => {
                  hapticLight();
                  setShowFilter((v) => !v);
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Filter circles"
                style={styles.iconBtn}
              >
                <Ionicons
                  name={excluded.size ? 'funnel' : 'funnel-outline'}
                  size={22}
                  color={colors.ink}
                />
              </Pressable>
              <Pressable
                onPress={() => {
                  hapticLight();
                  setMineMenuOpen(true);
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="My Actions settings"
                style={styles.iconBtn}
              >
                <Ionicons name="settings-outline" size={22} color={colors.ink} />
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={() => {
                hapticLight();
                setMenuOpen(true);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Circle settings"
              style={styles.iconBtn}
            >
              <Ionicons name="settings-outline" size={22} color={colors.ink} />
            </Pressable>
          )}
        </View>
      </View>

      {isMine ? null : (
        <View style={styles.segmentRow}>
          <View style={styles.segmentTabs}>
            <SegmentTabs
              options={[
                { key: 'actions' as const, label: 'Actions', count: openActions.length },
                { key: 'projects' as const, label: 'Projects', count: projects.length },
                { key: 'notes' as const, label: 'Notes', count: notes.length },
                ...(goalsEnabled
                  ? [{ key: 'goals' as const, label: 'Goals', count: circleGoals.length }]
                  : []),
              ]}
              value={boardTab}
              onChange={selectBoardTab}
            />
          </View>
          {deskMode && !isMine ? (
            <View style={styles.deskToggle}>
              <DeskViewToggle value={deskView} onChange={setDeskView} />
            </View>
          ) : null}
          {deskMode ? (
            // Desktop has no filter button; this keeps the toggle's right margin.
            <View style={styles.filterSpacer} />
          ) : null}
          {showingProjects || isWide || view === 'people' ? null : (
            <Pressable
              onPress={() => {
                hapticLight();
                setShowFilter((value) => !value);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Filter assignees"
              style={styles.filterBtn}
            >
              <Ionicons
                name={assigneeFilter.size ? 'funnel' : 'funnel-outline'}
                size={20}
                color={colors.ink}
              />
            </Pressable>
          )}
        </View>
      )}

      {isMine && showFilter ? (
        <View style={styles.filterRow}>
          {spaces.map((s) => {
            const on = !excluded.has(s.id);
            return (
              <Pressable
                key={s.id}
                onPress={() => {
                  hapticLight();
                  setExcluded((prev) => {
                    const nextSet = new Set(prev);
                    if (nextSet.has(s.id)) nextSet.delete(s.id);
                    else nextSet.add(s.id);
                    return nextSet;
                  });
                }}
                style={[styles.chip, on ? styles.chipOn : styles.chipOff]}
              >
                <AccentDot color={s.color} size={8} />
                <Text variant="meta" color={on ? colors.brandDeep : colors.inkFaint}>
                  {s.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {!isMine && showFilter ? (
        <View style={styles.filterRow}>
          <Text variant="meta" color={colors.inkFaint} style={styles.filterHint}>
            Pick people to show only their tasks. Leave them all off to show everyone.
          </Text>
          <Pressable
            onPress={() => {
              hapticLight();
              setAssigneeFilter((prev) => {
                const next = new Set(prev);
                if (next.has(UNASSIGNED_FILTER)) next.delete(UNASSIGNED_FILTER);
                else next.add(UNASSIGNED_FILTER);
                return next;
              });
            }}
            style={[
              styles.chip,
              assigneeFilter.has(UNASSIGNED_FILTER) ? styles.chipOn : styles.chipOff,
            ]}
          >
            <Text
              variant="meta"
              color={assigneeFilter.has(UNASSIGNED_FILTER) ? colors.brandDeep : colors.inkFaint}
            >
              Unassigned
            </Text>
          </Pressable>
          {roster.map((member) => {
            const on = assigneeFilter.has(member.user_id);
            const label = member.profile?.display_name ?? 'Member';
            return (
              <Pressable
                key={member.user_id}
                onPress={() => {
                  hapticLight();
                  setAssigneeFilter((prev) => {
                    const next = new Set(prev);
                    if (next.has(member.user_id)) next.delete(member.user_id);
                    else next.add(member.user_id);
                    return next;
                  });
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={label}
                style={[styles.chip, on ? styles.chipOn : styles.chipOff]}
              >
                <Text variant="meta" color={on ? colors.brandDeep : colors.inkFaint}>
                  {label}
                  {member.is_agent ? ' · Agent' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </>
  );

  const listContentStyle = [
    styles.listContent,
    reorderActive && styles.reorderContent,
    !selection.active && !isWide && { paddingTop: collapse.contentOffset + spacing.sm },
  ];
  const listEmpty = isLoading ? null : isError ? (
    <EmptyState
      icon="cloud-offline-outline"
      title="Could not load tasks"
      body="Pull to refresh and try again."
    />
  ) : (
    <EmptyState {...(isMine ? MINE_EMPTY : EMPTY_COPY).todo} />
  );
  const refreshControl = (
    <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.brand} />
  );

  return (
    <View style={[styles.container, (isWide || selection.active) && { paddingTop: insets.top }]}>
      {selection.active ? (
        <SelectionHeader listIds={selectableIds} wide={isWide} />
      ) : isWide ? (
        headerBody
      ) : (
        <CollapsingScreenHeader
          topInset={insets.top}
          onLayout={collapse.onLayout}
          animatedStyle={collapse.animatedStyle}
          pointerEvents={collapse.pointerEvents}
        >
          {headerBody}
        </CollapsingScreenHeader>
      )}

      <View style={styles.workArea}>
      <View style={styles.listFlex}>
      {deskMode && view === 'board' ? (
        <CircleBoard
          tasks={visibleTasks}
          agentIds={agentIds}
          selectedId={panelTaskId}
          mediaByTask={mediaByTask}
          showSpaceTag={isMine}
          canWriteTask={canWriteTask}
          onOpen={openTask}
          onChangeStatus={changeStatus}
          canReorderTask={canReorderTask}
          onDropTask={dropTask}
          onAdd={writable ? openCreate : undefined}
          onOpenCompleted={() =>
            router.push((isMine ? '/mine/completed' : `/space/${selectedSpaceId}/completed`) as never)
          }
        />
      ) : deskMode && view === 'people' && !isMine ? (
        <PeopleView
          tasks={tasks}
          members={deskMembers}
          selectedId={panelTaskId}
          mediaByTask={mediaByTask}
          canWriteTask={canWriteTask}
          canReorderTask={canReorderTask}
          onOpen={openTask}
          onDropPerson={dropPerson}
        />
      ) : showingGoals ? (
        <GoalsPane
          spaceId={selectedSpaceId}
          onScroll={collapse.onScroll}
          contentContainerStyle={listContentStyle}
        />
      ) : showingNotes ? (
        <NotesPane
          notes={notes}
          isLoading={notesLoading}
          isError={notesError}
          refreshing={notesRefetching}
          onRefresh={() => void refetchNotes()}
          onOpen={(note) => router.push(`/note/${note.id}` as never)}
          onScroll={collapse.onScroll}
          contentContainerStyle={listContentStyle}
        />
      ) : showingProjects ? (
        <ProjectsPane
          projects={projects}
          stats={projectStats}
          isLoading={projectsLoading}
          isError={projectsError}
          refreshing={projectsRefetching}
          onRefresh={() => void refetchProjects()}
          onOpen={(project) =>
            // Desktop opens the project in the side panel; phones keep the full page.
            isWide
              ? setPanelProjectId(project.id)
              : router.push(`/space/${selectedSpaceId}/project/${project.id}` as never)
          }
          onScroll={collapse.onScroll}
          contentContainerStyle={listContentStyle}
        />
      ) : reorderActive ? (
        <TaskReorderList
          tasks={reorderItems}
          canDragTask={(task) => canReorderTask(task.space_id)}
          onCommitRank={(id, rank) => {
            const task = reorderItems.find((item) => item.id === id);
            if (!task || !canReorderTask(task.space_id)) return;
            updateRank.mutate({ id, rank });
          }}
          onScrollOffsetChange={collapse.onScrollOffsetChange}
          contentContainerStyle={listContentStyle}
          ListEmptyComponent={listEmpty}
          refreshControl={refreshControl}
        />
      ) : (
        <Animated.FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          onScroll={collapse.onScroll}
          scrollEventThrottle={16}
          style={styles.listFlex}
          contentContainerStyle={listContentStyle}
          ListEmptyComponent={listEmpty}
          refreshControl={refreshControl}
        />
      )}
      </View>
      </View>

      <TaskPanelOverlay
        taskId={isWide ? panelTaskId : null}
        project={
          isWide && panelProjectId && selectedSpaceId
            ? { id: panelProjectId, spaceId: selectedSpaceId }
            : null
        }
        onClose={closePanel}
      />

      <SelectionActionBar tasks={tasks} projects={isMine || showingProjects ? [] : projects} />

      <ScheduleDaySheet
        title={scheduling?.title ?? null}
        currentDay={scheduling ? (planFor(scheduling.id)?.day ?? null) : null}
        onPick={pickDay}
        onRemove={() => {
          const task = scheduling;
          setScheduling(null);
          if (task) removePlan(task);
        }}
        onClose={() => setScheduling(null)}
      />

      {canReorderList && !selection.active && !showingProjects ? (
        <Pressable
          onPress={toggleReorder}
          accessibilityRole="button"
          accessibilityLabel={reorderActive ? 'Done reordering' : 'Reorder tasks'}
          accessibilityState={{ selected: reorderActive }}
          style={[
            styles.fab,
            styles.fabLeft,
            reorderActive && styles.fabActive,
            { bottom: insets.bottom + spacing.lg },
          ]}
        >
          <Ionicons
            name={reorderActive ? 'checkmark' : 'swap-vertical'}
            size={30}
            color={colors.onBrand}
          />
        </Pressable>
      ) : null}

      {writable && !selection.active && !reorderActive ? (
        <Pressable
          onPress={openCreate}
          accessibilityRole="button"
          accessibilityLabel={
            showingGoals ? 'Set a goal' : showingNotes ? 'Add note' : showingProjects ? 'Add project' : 'Add action'
          }
          style={[
            styles.fab,
            styles.fabRight,
            { bottom: insets.bottom + spacing.lg },
          ]}
        >
          <Ionicons name="add" size={30} color={colors.onBrand} />
        </Pressable>
      ) : null}

      {isMine ? (
        <MineMenuSheet visible={mineMenuOpen} onClose={() => setMineMenuOpen(false)} />
      ) : (
        <>
          <CircleMenuSheet
            visible={menuOpen}
            spaceId={selectedSpaceId}
            onClose={() => setMenuOpen(false)}
          />
          <ProjectFormSheet
            visible={projectFormOpen}
            spaceId={selectedSpaceId}
            onClose={() => setProjectFormOpen(false)}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  // Match the Kanban board's horizontal padding so the title and actions
  // line up with the first and last columns.
  headerWide: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg },
  iconBtn: { padding: spacing.xs },
  titleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titleText: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  segmentRow: { flexDirection: 'row', alignItems: 'center' },
  segmentTabs: { flex: 1 },
  filterBtn: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  filterHint: { width: '100%' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  chipOn: { backgroundColor: colors.brandSoft, borderColor: colors.brandSoft },
  chipOff: { backgroundColor: colors.surfaceAlt, borderColor: colors.hairline },
  listFlex: { flex: 1 },
  workArea: { flex: 1, flexDirection: 'row', minHeight: 0 },
  deskToggle: { paddingLeft: spacing.md },
  filterSpacer: { width: spacing.xl },
  listContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 120, flexGrow: 1 },
  reorderContent: { paddingHorizontal: 0 },
  fab: {
    position: 'absolute',
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 40,
    ...shadows.floating,
  },
  fabLeft: { left: spacing.lg },
  fabRight: { right: spacing.lg },
  fabActive: { backgroundColor: colors.brandDeep },
});
