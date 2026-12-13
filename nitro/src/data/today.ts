import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { qk } from '@/lib/queryClient';
import { compareRank } from '@/lib/rank';
import { supabase } from '@/lib/supabase';
import {
  bottomTodayRank,
  dayMatches,
  insertTodayLine,
  localToday,
  shiftDay,
  preferFreshTodayLines,
  previewRoutineIds,
  replaceTodayLineId,
  shareTodayLines,
  withLinePatch,
  withRoutinePatch,
  withoutTodayLine,
  withoutVirtualRoutine,
  type PlannerSection,
  type TodayLine,
} from '@/lib/today';
import type { TaskStatus, TaskWithRefs } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

type TaskJoin = {
  id: string;
  title: string;
  status: string;
  space:
    | { id: string; name: string; color: string }
    | { id: string; name: string; color: string }[]
    | null;
};

type RoutineJoinRow = { days: number; active: boolean; section?: string | null };
type RoutineJoin = RoutineJoinRow | RoutineJoinRow[] | null;

type TodayRow = {
  id: string;
  day: string;
  text: string | null;
  task_id: string | null;
  routine_id: string | null;
  rank: string;
  checked_at: string | null;
  dismissed_at: string | null;
  created_at: string;
  focused_at?: string | null;
  task: TaskJoin | TaskJoin[] | null;
  routine: RoutineJoin;
};

const TODAY_SELECT =
  'id, day, text, task_id, routine_id, rank, checked_at, dismissed_at, created_at, focused_at, task:tasks(id, title, status, space:spaces(id, name, color)), routine:today_routines(days, active, section)';

function toSection(value: string | null | undefined): PlannerSection {
  return value === 'evening' ? 'evening' : 'morning';
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function mapTodayRow(row: TodayRow): TodayLine {
  const task = one(row.task);
  const space = one(task?.space);
  const routine = one(row.routine);
  return {
    id: row.id,
    day: row.day,
    text: row.text,
    taskId: row.task_id,
    taskTitle: task?.title ?? null,
    taskStatus: task?.status ?? null,
    spaceId: space?.id ?? null,
    spaceName: space?.name ?? null,
    spaceColor: space?.color ?? null,
    routineId: row.routine_id,
    repeatDays: routine?.days ?? null,
    routineActive: routine?.active ?? false,
    rank: row.rank,
    checkedAt: row.checked_at,
    createdAt: row.created_at,
    section: row.routine_id ? toSection(routine?.section) : null,
    focused: !row.routine_id && Boolean(row.focused_at),
  };
}

async function fetchTodayRows(day: string): Promise<TodayRow[]> {
  const { data, error } = await supabase
    .from('today_items')
    .select(TODAY_SELECT)
    .eq('day', day)
    .order('rank', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as TodayRow[];
}

/** Visible lines. A dismissed row stays in the table so it does not roll or repeat today. */
function visibleTodayLines(rows: readonly TodayRow[]): TodayLine[] {
  return rows.filter((row) => row.dismissed_at == null).map(mapTodayRow);
}

async function fetchTodayLines(day: string): Promise<TodayLine[]> {
  return visibleTodayLines(await fetchTodayRows(day));
}

/**
 * ensure_today is idempotent after the first prepare, but calling it on every
 * tick still replaces the cached rows when the read returns. Skip it once this
 * session has prepared the day. A pull-to-refresh still reads the latest rows.
 */
const preparedTodayDays = new Set<string>();

async function ensureTodayPrepared(userId: string, day: string) {
  const key = `${userId}:${day}`;
  if (preparedTodayDays.has(key)) return;
  const { error } = await supabase.rpc('ensure_today', { p_day: day });
  if (error) throw error;
  preparedTodayDays.add(key);
}

/**
 * Bumped when a Today edit is applied locally. A fetch that started earlier
 * returns the cache instead of the stale server payload, so the list does
 * not jump back.
 */
let todayFetchGenerationValue = 0;
let todaySettledVersion = 0;
let pendingTodayEdits = 0;

function todayFetchGeneration(): number {
  return todayFetchGenerationValue;
}

function bumpTodayFetchGeneration() {
  todayFetchGenerationValue += 1;
}

function todaySettled(): number {
  return todaySettledVersion;
}

function markTodaySettled() {
  todaySettledVersion += 1;
}

function todayEditsInFlight(): number {
  return pendingTodayEdits;
}

/**
 * Clear the optimistic-edit guard so an explicit pull-to-refresh returns server
 * truth. Without this, a leaked in-flight counter makes refetches keep the
 * cached list and the pull appears to do nothing.
 */
export function forceTodayFresh() {
  pendingTodayEdits = 0;
}

let pendingLineSerial = 0;

function nextPendingLineId(): string {
  pendingLineSerial += 1;
  return `pending:${pendingLineSerial}`;
}

type TodaySnapshot = [queryKey: readonly unknown[], data: TodayLine[] | undefined][];

function captureTodayLists(qc: QueryClient, userId: string): TodaySnapshot {
  return [
    ...qc.getQueriesData<TodayLine[]>({ queryKey: ['today', userId] }),
    ...qc.getQueriesData<TodayLine[]>({ queryKey: ['yesterday', userId] }),
    ...qc.getQueriesData<TodayLine[]>({ queryKey: ['tomorrow', userId] }),
    ...qc.getQueriesData<TodayLine[]>({ queryKey: ['today-review', userId] }),
  ];
}

function restoreTodayLists(qc: QueryClient, snapshot: TodaySnapshot | undefined) {
  if (!snapshot) return;
  for (const [key, data] of snapshot) qc.setQueryData(key, data);
}

function mapTodayLists(
  qc: QueryClient,
  userId: string,
  map: (lines: TodayLine[]) => TodayLine[],
) {
  for (const [key, data] of captureTodayLists(qc, userId)) {
    if (!data) continue;
    const next = map(data);
    if (next !== data) qc.setQueryData(key, next);
  }
}

function findTodayLine(qc: QueryClient, userId: string, id: string): TodayLine | undefined {
  for (const [, data] of captureTodayLists(qc, userId)) {
    const found = data?.find((line) => line.id === id);
    if (found) return found;
  }
  return undefined;
}

function findRoutinePreview(qc: QueryClient, userId: string, routineId: string): TodayLine | undefined {
  for (const [, data] of captureTodayLists(qc, userId)) {
    const found = data?.find((line) => line.virtual && line.routineId === routineId);
    if (found) return found;
  }
  return undefined;
}

function dayQueryKey(userId: string, day: string, asOf: string) {
  if (day === asOf) return qk.today(userId, day);
  if (day < asOf) return qk.yesterday(userId, day);
  return qk.tomorrow(userId, day);
}

function dayListKey(userId: string, day: string, scope: 'yesterday' | 'today' | 'tomorrow') {
  if (scope === 'yesterday') return qk.yesterday(userId, day);
  if (scope === 'tomorrow') return qk.tomorrow(userId, day);
  return qk.today(userId, day);
}

/**
 * Optimistic edits update the cache before the first await, so the list
 * paints the new row in the same turn as the tap. The snapshot is what we
 * put back if the write fails.
 */
async function beginTodayEdit(qc: QueryClient, userId: string, apply: () => void) {
  bumpTodayFetchGeneration();
  pendingTodayEdits += 1;
  try {
    const snapshot = captureTodayLists(qc, userId);
    apply();
    await qc.cancelQueries({ queryKey: ['today', userId] });
    await qc.cancelQueries({ queryKey: ['yesterday', userId] });
    await qc.cancelQueries({ queryKey: ['tomorrow', userId] });
    return snapshot;
  } catch (error) {
    pendingTodayEdits = Math.max(0, pendingTodayEdits - 1);
    throw error;
  }
}

/**
 * Open one-off lines from before this day. Routines are left out.
 * Opening a day does not move these. The Today screen shows yesterday on
 * its own page; this list is what agents still read for older open lines.
 */
export function useOpenPastToday(day: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.todayReview(userId ?? '', day),
    enabled: !!userId && !!day,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<TodayLine[]> => {
      const { data, error } = await supabase
        .from('today_items')
        .select(TODAY_SELECT)
        .lt('day', day)
        .is('routine_id', null)
        .is('checked_at', null)
        .is('dismissed_at', null)
        .order('day', { ascending: false })
        .order('rank', { ascending: false })
        .limit(40);
      if (error) throw error;
      return visibleTodayLines((data ?? []) as unknown as TodayRow[]);
    },
  });
}

/**
 * Yesterday's stored lines. Does not prepare the day, so routines are not
 * inserted and nothing is carried onto today.
 */
export function useYesterdayList(day: string) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.yesterday(userId ?? '', day),
    enabled: !!userId && !!day,
    refetchOnWindowFocus: false,
    structuralSharing: shareTodayLines,
    queryFn: async (): Promise<TodayLine[]> => {
      const user = userId;
      if (!user) return [];
      const started = todayFetchGeneration();
      const settled = todaySettled();
      const fetched = await fetchTodayLines(day);
      return preferFreshTodayLines({
        startedGeneration: started,
        currentGeneration: todayFetchGeneration(),
        startedSettled: settled,
        currentSettled: todaySettled(),
        editsInFlight: todayEditsInFlight(),
        fetched,
        cached: qc.getQueryData<TodayLine[]>(qk.yesterday(user, day)),
      });
    },
  });
}

/** Prepare the day, then read it. Later reads in this session skip ensure_today. */
export function useTodayList(day: string) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.today(userId ?? '', day),
    enabled: !!userId && !!day,
    // Focus already defaults off. Keep it off here so a window focus cannot
    // refetch the list into a loading state. There is no realtime subscription.
    refetchOnWindowFocus: false,
    structuralSharing: shareTodayLines,
    queryFn: async (): Promise<TodayLine[]> => {
      const user = userId;
      if (!user) return [];
      const started = todayFetchGeneration();
      const settled = todaySettled();
      await ensureTodayPrepared(user, day);
      const fetched = await fetchTodayLines(day);
      return preferFreshTodayLines({
        startedGeneration: started,
        currentGeneration: todayFetchGeneration(),
        startedSettled: settled,
        currentSettled: todaySettled(),
        editsInFlight: todayEditsInFlight(),
        fetched,
        cached: qc.getQueryData<TodayLine[]>(qk.today(user, day)),
      });
    },
  });
}

type RoutineRow = {
  id: string;
  text: string | null;
  task_id: string | null;
  days: number;
  rank: string;
  active: boolean;
  created_at: string;
  section?: string | null;
  task: TaskJoin | TaskJoin[] | null;
};

const ROUTINE_SELECT =
  'id, text, task_id, days, rank, active, created_at, section, task:tasks(id, title, status, space:spaces(id, name, color))';

async function fetchActiveRoutines(): Promise<RoutineRow[]> {
  const { data, error } = await supabase.from('today_routines').select(ROUTINE_SELECT).eq('active', true);
  if (error) throw error;
  return (data ?? []) as unknown as RoutineRow[];
}

function routineLine(day: string, routine: RoutineRow): TodayLine {
  const task = one(routine.task);
  const space = one(task?.space);
  return {
    id: `preview:${routine.id}`,
    day,
    text: routine.text,
    taskId: routine.task_id,
    taskTitle: task?.title ?? null,
    taskStatus: task?.status ?? null,
    spaceId: space?.id ?? null,
    spaceName: space?.name ?? null,
    spaceColor: space?.color ?? null,
    routineId: routine.id,
    repeatDays: routine.days,
    routineActive: routine.active,
    rank: routine.rank,
    checkedAt: null,
    createdAt: routine.created_at,
    virtual: true,
    section: toSection(routine.section),
    focused: false,
  };
}

/**
 * Tomorrow, without preparing it. Stored plans plus routines due that
 * weekday. The routines are not written as rows.
 */
export function useTomorrowPlan(day: string) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.tomorrow(userId ?? '', day),
    enabled: !!userId && !!day,
    refetchOnWindowFocus: false,
    structuralSharing: shareTodayLines,
    queryFn: async (): Promise<TodayLine[]> => {
      const user = userId;
      if (!user) return [];
      const started = todayFetchGeneration();
      const settled = todaySettled();
      const [rows, routines] = await Promise.all([fetchTodayRows(day), fetchActiveRoutines()]);
      const items = visibleTodayLines(rows);
      const previews = new Set(
        previewRoutineIds(
          day,
          rows.flatMap((row) => (row.routine_id ? [row.routine_id] : [])),
          routines.map((routine) => ({
            id: routine.id,
            text: routine.text,
            taskId: routine.task_id,
            days: routine.days,
            rank: routine.rank,
            active: routine.active,
          })),
        ),
      );
      const fetched = [...items, ...routines.filter((routine) => previews.has(routine.id)).map((routine) => routineLine(day, routine))].sort(
        (a, b) => compareRank(a.rank, b.rank) || a.createdAt.localeCompare(b.createdAt),
      );
      return preferFreshTodayLines({
        startedGeneration: started,
        currentGeneration: todayFetchGeneration(),
        startedSettled: settled,
        currentSettled: todaySettled(),
        editsInFlight: todayEditsInFlight(),
        fetched,
        cached: qc.getQueryData<TodayLine[]>(qk.tomorrow(user, day)),
      });
    },
  });
}

export type OpenTaskChoice = {
  id: string;
  title: string;
  spaceName: string;
  spaceColor: string;
  rank: string | null;
  dueDate: string | null;
  position: number;
  createdAt: string;
};

/** Same order as the Mine tab: manual rank first, then due date, position, age. */
function compareChoiceUrgency(a: OpenTaskChoice, b: OpenTaskChoice): number {
  const byRank = compareRank(a.rank ?? '', b.rank ?? '');
  if (byRank !== 0) return byRank;
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  }
  if (a.position !== b.position) return a.position - b.position;
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

export function useOpenTaskChoices(search: string, enabled: boolean) {
  const term = search.trim().replace(/[%_\\]/g, '');
  return useQuery({
    queryKey: qk.todayTaskChoices(term),
    enabled,
    queryFn: async (): Promise<OpenTaskChoice[]> => {
      let query = supabase
        .from('tasks')
        .select('id, title, status, rank, due_date, position, created_at, space:spaces(id, name, color)')
        .neq('status', 'done')
        .limit(60);
      if (term) query = query.ilike('title', `%${term}%`);
      const { data, error } = await query;
      if (error) throw error;
      const rows = (data ?? []) as unknown as {
        id: string;
        title: string;
        rank: string | null;
        due_date: string | null;
        position: number | null;
        created_at: string;
        space: TaskJoin['space'];
      }[];
      return rows
        .map((row) => {
          const space = one(row.space);
          return {
            id: row.id,
            title: row.title,
            spaceName: space?.name ?? 'Circle',
            spaceColor: space?.color ?? 'sage',
            rank: row.rank,
            dueDate: row.due_date,
            position: row.position ?? 0,
            createdAt: row.created_at,
          };
        })
        .sort(compareChoiceUrgency);
    },
  });
}

function useRefreshToday() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return (editing?: boolean) => {
    if (editing && pendingTodayEdits > 0) pendingTodayEdits -= 1;
    // Any write that finished makes an in-flight read stale. The next refetch
    // starts after this bump, so it sees the committed rows.
    markTodaySettled();
    if (!userId) return;
    void qc.invalidateQueries({ queryKey: ['today', userId] });
    void qc.invalidateQueries({ queryKey: ['yesterday', userId] });
    void qc.invalidateQueries({ queryKey: ['tomorrow', userId] });
    void qc.invalidateQueries({ queryKey: ['today-review', userId] });
    void qc.invalidateQueries({ queryKey: ['today-suggestions', userId] });
  };
}

export type TodaySuggestion = {
  taskId: string;
  title: string;
  status: string;
  dueDate: string | null;
  rank: string;
  spaceId: string;
  spaceName: string;
  spaceColor: string;
};

type SuggestionRow = {
  task_id: string;
  title: string;
  status: string;
  due_date: string | null;
  rank: string;
  space_id: string;
  space_name: string;
  space_color: string;
  slot: number;
};

function mapSuggestion(row: SuggestionRow): TodaySuggestion {
  return {
    taskId: row.task_id,
    title: row.title,
    status: row.status,
    dueDate: row.due_date,
    rank: row.rank,
    spaceId: row.space_id,
    spaceName: row.space_name,
    spaceColor: row.space_color,
  };
}

/** Mine actions offered on today or tomorrow. Yesterday does not ask. */
export function useTodaySuggestions(day: string, enabled: boolean) {
  const { userId } = useAuth();
  const asOf = localToday();
  const offered = day === asOf || day === shiftDay(asOf, 1);
  return useQuery({
    queryKey: qk.todaySuggestions(userId ?? '', day),
    enabled: !!userId && enabled && offered,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<TodaySuggestion[]> => {
      const { data, error } = await supabase.rpc('list_today_suggestions', {
        p_day: day,
        p_as_of: asOf,
      });
      if (error) throw error;
      return ((data ?? []) as SuggestionRow[]).map(mapSuggestion);
    },
  });
}

function withoutSuggestion(items: readonly TodaySuggestion[], taskId: string): TodaySuggestion[] {
  if (!items.some((item) => item.taskId === taskId)) return items as TodaySuggestion[];
  return items.filter((item) => item.taskId !== taskId);
}

function blankLine(day: string, id: string, rank: string, createdAt: string): TodayLine {
  return {
    id,
    day,
    text: null,
    taskId: null,
    taskTitle: null,
    taskStatus: null,
    spaceId: null,
    spaceName: null,
    spaceColor: null,
    routineId: null,
    repeatDays: null,
    routineActive: false,
    rank,
    checkedAt: null,
    createdAt,
  };
}

function placeOptimisticLine(qc: QueryClient, userId: string, day: string, asOf: string, line: TodayLine) {
  const key = dayQueryKey(userId, day, asOf);
  const current = qc.getQueryData<TodayLine[]>(key) ?? [];
  qc.setQueryData(key, insertTodayLine(current, line));
}

export type TodayTextDraft = {
  text: string;
  /** Where to file it. Left out, the line lands under everything on the day. */
  rank?: string;
};

export type TodayReorder = {
  id: string;
  rank: string;
  day: string;
  scope: 'yesterday' | 'today' | 'tomorrow';
  lines: TodayLine[];
};

export type TodayTaskDraft = {
  taskId: string;
  title: string;
  spaceName: string;
  spaceColor: string;
  /** Where it lands in the day. Leave out for the bottom. */
  rank?: string;
};

export type TodayCheck = {
  id: string;
  checked: boolean;
  /** Set when the tick also moves the linked task. The line updates immediately. */
  taskId?: string;
  taskStatus?: TaskStatus;
};

export function useAddTodayText(day: string) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  const asOf = localToday();
  return useMutation({
    mutationFn: async ({ text, rank }: TodayTextDraft) => {
      const { data, error } = await supabase.rpc('add_today_item', {
        p_day: day,
        p_text: text,
        p_task_id: null,
        p_as_of: asOf,
      });
      if (error) throw error;
      // add_today_item always files a line under the day, so one written at a
      // seam is moved into place right after. A failure here is not worth
      // unwinding the add: the line exists, and the refetch settles it at the
      // bottom, which is where it would have landed anyway.
      if (data && rank) {
        const { error: moveError } = await supabase.rpc('move_today_item', {
          p_item_id: data,
          p_rank: rank,
        });
        if (moveError) console.warn('today: could not place the new line', moveError);
      }
      return data;
    },
    onMutate: async ({ text, rank }) => {
      if (!userId) return { snapshot: undefined, tempId: undefined, editing: false };
      const tempId = nextPendingLineId();
      const snapshot = await beginTodayEdit(qc, userId, () => {
        const current = qc.getQueryData<TodayLine[]>(dayQueryKey(userId, day, asOf)) ?? [];
        placeOptimisticLine(
          qc,
          userId,
          day,
          asOf,
          {
            ...blankLine(day, tempId, rank ?? bottomTodayRank(current), new Date().toISOString()),
            text,
          },
        );
      });
      return { snapshot, tempId, editing: true };
    },
    onError: (_error, _text, context) => restoreTodayLists(qc, context?.snapshot),
    onSuccess: (id, _text, context) => {
      if (!userId || !context?.tempId || !id) return;
      mapTodayLists(qc, userId, (lines) => replaceTodayLineId(lines, context.tempId!, id));
    },
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

export function useAddTodayTask(day: string) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  const asOf = localToday();
  return useMutation({
    mutationFn: async (input: TodayTaskDraft) => {
      const { data, error } = await supabase.rpc('add_today_item', {
        p_day: day,
        p_text: null,
        p_task_id: input.taskId,
        p_as_of: asOf,
      });
      if (error) throw error;
      // As with a written line: filed at the bottom, then moved into place.
      if (data && input.rank) {
        const { error: moveError } = await supabase.rpc('move_today_item', {
          p_item_id: data,
          p_rank: input.rank,
        });
        if (moveError) console.warn('today: could not place the new action', moveError);
      }
      return data;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, tempId: undefined, suggestions: undefined, editing: false };
      const tempId = nextPendingLineId();
      // Adding to today also takes the action off tomorrow's suggestions.
      const suggestionDays = day === asOf ? [asOf, shiftDay(asOf, 1)] : [day];
      const suggestions = suggestionDays.flatMap((suggestionDay) => {
        const items = qc.getQueryData<TodaySuggestion[]>(qk.todaySuggestions(userId, suggestionDay));
        return items ? [{ day: suggestionDay, items }] : [];
      });
      const snapshot = await beginTodayEdit(qc, userId, () => {
        const current = qc.getQueryData<TodayLine[]>(dayQueryKey(userId, day, asOf)) ?? [];
        placeOptimisticLine(qc, userId, day, asOf, {
          ...blankLine(day, tempId, input.rank ?? bottomTodayRank(current), new Date().toISOString()),
          taskId: input.taskId,
          taskTitle: input.title,
          spaceId: null,
          spaceName: input.spaceName,
          spaceColor: input.spaceColor,
        });
        for (const saved of suggestions) {
          qc.setQueryData(
            qk.todaySuggestions(userId, saved.day),
            withoutSuggestion(saved.items, input.taskId),
          );
        }
      });
      return { snapshot, tempId, suggestions, editing: true };
    },
    onError: (_error, _input, context) => {
      restoreTodayLists(qc, context?.snapshot);
      if (!userId || !context?.suggestions) return;
      for (const saved of context.suggestions) {
        qc.setQueryData(qk.todaySuggestions(userId, saved.day), saved.items);
      }
    },
    onSuccess: (id, _input, context) => {
      if (!userId || !context?.tempId || !id) return;
      mapTodayLists(qc, userId, (lines) => replaceTodayLineId(lines, context.tempId!, id));
    },
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

/**
 * Which of the signed-in person's tasks are already on today, mapped to the
 * today_items row that puts them there. Lets a list anywhere (Mine, a circle)
 * show the "Today" toggle in its selected state and pull the action back off.
 */
export function useTodayTaskLinks() {
  const { userId } = useAuth();
  const day = localToday();
  return useQuery({
    queryKey: qk.todayTaskLinks(userId ?? 'anon', day),
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('today_items')
        .select('id, task_id')
        .eq('day', day)
        .is('dismissed_at', null)
        .not('task_id', 'is', null);
      if (error) throw error;
      const links: Record<string, string> = {};
      for (const row of (data ?? []) as { id: string; task_id: string | null }[]) {
        if (row.task_id) links[row.task_id] = row.id;
      }
      return links;
    },
  });
}

/**
 * Toggle whether an action sits on today. Adds it when it is off, removes the
 * matching today_items row when it is on. `itemId` is that row's id from
 * {@link useTodayTaskLinks} (undefined means the task is not on today yet).
 */
export function useToggleTodayTask() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const day = localToday();
  const add = useAddTodayTask(day);
  const remove = useDeleteTodayItem();
  const key = qk.todayTaskLinks(userId ?? 'anon', day);
  return useMutation({
    mutationFn: async (input: { task: TaskWithRefs; itemId?: string }) => {
      if (input.itemId) {
        await remove.mutateAsync(input.itemId);
      } else {
        await add.mutateAsync({
          taskId: input.task.id,
          title: input.task.title,
          spaceName: input.task.space?.name ?? '',
          spaceColor: input.task.space?.color ?? '',
        });
      }
    },
    onMutate: async (input) => {
      if (!userId) return { previous: undefined };
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Record<string, string>>(key);
      qc.setQueryData<Record<string, string>>(key, (current) => {
        const next = { ...(current ?? {}) };
        if (input.itemId) delete next[input.task.id];
        else next[input.task.id] = 'pending';
        return next;
      });
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous !== undefined) qc.setQueryData(key, context.previous);
    },
    onSettled: () => {
      if (userId) void qc.invalidateQueries({ queryKey: key });
    },
  });
}

export type ScheduledTaskDay = { itemId: string; day: string };

/**
 * Open actions planned on a later day, keyed by task. The nearest day wins.
 * Lets an action list show the day on its chip instead of a plain Today.
 */
export function useScheduledTaskDays() {
  const { userId } = useAuth();
  const day = localToday();
  return useQuery({
    queryKey: qk.todayTaskSchedule(userId ?? 'anon', day),
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('today_items')
        .select('id, task_id, day')
        .gt('day', day)
        .is('dismissed_at', null)
        .is('checked_at', null)
        .is('routine_id', null)
        .not('task_id', 'is', null)
        .order('day', { ascending: true });
      if (error) throw error;
      const plans: Record<string, ScheduledTaskDay> = {};
      for (const row of (data ?? []) as { id: string; task_id: string | null; day: string }[]) {
        if (row.task_id && !plans[row.task_id]) plans[row.task_id] = { itemId: row.id, day: row.day };
      }
      return plans;
    },
  });
}

type PlanCaches = {
  links: Record<string, string> | undefined;
  plans: Record<string, ScheduledTaskDay> | undefined;
};

/**
 * Put an action on a chosen day's plan. `replaceItemId` is the line that has
 * it on another day now, which is removed once the new day has it, so a
 * refused add never leaves the action on no day at all.
 */
export function useScheduleTaskOnDay() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  const asOf = localToday();
  const linksKey = qk.todayTaskLinks(userId ?? 'anon', asOf);
  const plansKey = qk.todayTaskSchedule(userId ?? 'anon', asOf);
  return useMutation({
    mutationFn: async (input: { taskId: string; day: string; replaceItemId?: string }) => {
      const { error } = await supabase.rpc('add_today_item', {
        p_day: input.day,
        p_text: null,
        p_task_id: input.taskId,
        p_as_of: asOf,
      });
      if (error) throw error;
      if (input.replaceItemId) {
        const { error: removeError } = await supabase.rpc('delete_today_item', {
          p_item_id: input.replaceItemId,
        });
        if (removeError) throw removeError;
      }
    },
    onMutate: async (input): Promise<PlanCaches> => {
      await qc.cancelQueries({ queryKey: linksKey });
      const previous: PlanCaches = {
        links: qc.getQueryData<Record<string, string>>(linksKey),
        plans: qc.getQueryData<Record<string, ScheduledTaskDay>>(plansKey),
      };
      const links = { ...(previous.links ?? {}) };
      const plans = { ...(previous.plans ?? {}) };
      delete links[input.taskId];
      delete plans[input.taskId];
      if (input.day === asOf) links[input.taskId] = 'pending';
      else plans[input.taskId] = { itemId: 'pending', day: input.day };
      qc.setQueryData(linksKey, links);
      qc.setQueryData(plansKey, plans);
      return previous;
    },
    onError: (_error, _input, previous) => {
      if (!previous) return;
      qc.setQueryData(linksKey, previous.links);
      qc.setQueryData(plansKey, previous.plans);
    },
    onSettled: () => {
      refresh(false);
      void qc.invalidateQueries({ queryKey: linksKey });
    },
  });
}

/** Take an action off the later day it was planned on. The action itself is untouched. */
export function useUnscheduleTask() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  const asOf = localToday();
  const plansKey = qk.todayTaskSchedule(userId ?? 'anon', asOf);
  return useMutation({
    mutationFn: async (input: { taskId: string; itemId: string }) => {
      const { error } = await supabase.rpc('delete_today_item', { p_item_id: input.itemId });
      if (error) throw error;
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: plansKey });
      const previous = qc.getQueryData<Record<string, ScheduledTaskDay>>(plansKey);
      const plans = { ...(previous ?? {}) };
      delete plans[input.taskId];
      qc.setQueryData(plansKey, plans);
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context) qc.setQueryData(plansKey, context.previous);
    },
    onSettled: () => {
      refresh(false);
      void qc.invalidateQueries({ queryKey: plansKey });
    },
  });
}

export function useCheckTodayItem() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: TodayCheck) => {
      if (input.taskId && input.taskStatus) {
        const { error } = await supabase
          .from('tasks')
          .update({ status: input.taskStatus, position: Date.now() })
          .eq('id', input.taskId);
        if (error) throw error;
      }
      const { error } = await supabase
        .from('today_items')
        .update({ checked_at: input.checked ? new Date().toISOString() : null })
        .eq('id', input.id);
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        const checkedAt = input.checked ? new Date().toISOString() : null;
        mapTodayLists(qc, userId, (lines) =>
          withLinePatch(lines, input.id, {
            checkedAt,
            ...(input.taskStatus ? { taskStatus: input.taskStatus } : {}),
          }),
        );
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSuccess: (_data, input) => {
      if (!input.taskId) return;
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['week-tasks'] });
      qc.invalidateQueries({ queryKey: qk.spaces });
    },
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

export function useMoveTodayItem() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: TodayReorder) => {
      const { error } = await supabase.rpc('move_today_item', {
        p_item_id: input.id,
        p_rank: input.rank,
      });
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        qc.setQueryData(dayListKey(userId, input.day, input.scope), input.lines);
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

export function useRenameTodayItem() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: { id: string; text: string }) => {
      const { error } = await supabase.rpc('rename_today_item', {
        p_item_id: input.id,
        p_text: input.text,
      });
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        mapTodayLists(qc, userId, (lines) => withLinePatch(lines, input.id, { text: input.text }));
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

export function useSetTodayRepeat() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: { id: string; days: number; section?: PlannerSection }) => {
      const { error } = await supabase.rpc('set_today_repeat', {
        p_item_id: input.id,
        p_days: input.days,
        p_section: input.section ?? null,
      });
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const line = findTodayLine(qc, userId, input.id);
      const snapshot = await beginTodayEdit(qc, userId, () => {
        mapTodayLists(qc, userId, (lines) => {
          if (input.days === 0) {
            return withLinePatch(lines, input.id, {
              routineId: null,
              routineActive: false,
              repeatDays: null,
            });
          }
          if (line && line.checkedAt === null && !dayMatches(input.days, line.day)) {
            return withoutTodayLine(lines, input.id);
          }
          return withLinePatch(lines, input.id, {
            repeatDays: input.days,
            routineActive: true,
            // Until the refetch brings the routine id, mark it as a routine so it
            // moves into its section straight away.
            routineId: line?.routineId ?? `pending-routine:${input.id}`,
            section: input.section ?? line?.section ?? 'morning',
            focused: false,
          });
        });
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

export function useMoveTodayItemToDay() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  const asOf = localToday();
  return useMutation({
    mutationFn: async (input: { id: string; day: string }) => {
      const { error } = await supabase.rpc('move_today_item_to_day', {
        p_item_id: input.id,
        p_day: input.day,
        p_as_of: asOf,
      });
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const line = findTodayLine(qc, userId, input.id);
      const snapshot = await beginTodayEdit(qc, userId, () => {
        if (!line || line.virtual || line.day === input.day) return;
        mapTodayLists(qc, userId, (lines) => withoutTodayLine(lines, line.id));
        const key = dayQueryKey(userId, input.day, asOf);
        const target = qc.getQueryData<TodayLine[]>(key) ?? [];
        const { virtual: _virtual, ...rest } = line;
        qc.setQueryData(
          key,
          insertTodayLine(target, {
            ...rest,
            day: input.day,
            rank: bottomTodayRank(target),
          }),
        );
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

/** Put a routine preview onto today. Tomorrow still shows the schedule. */
export function usePlaceTodayRoutine() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  const asOf = localToday();
  return useMutation({
    mutationFn: async (routineId: string) => {
      const { data, error } = await supabase.rpc('place_today_routine', {
        p_routine_id: routineId,
        p_as_of: asOf,
      });
      if (error) throw error;
      return data;
    },
    onMutate: async (routineId) => {
      if (!userId) return { snapshot: undefined, tempId: undefined, editing: false };
      const preview = findRoutinePreview(qc, userId, routineId);
      const tempId = nextPendingLineId();
      const snapshot = await beginTodayEdit(qc, userId, () => {
        if (!preview) return;
        const key = qk.today(userId, asOf);
        const current = qc.getQueryData<TodayLine[]>(key) ?? [];
        const { virtual: _virtual, ...rest } = preview;
        qc.setQueryData(
          key,
          insertTodayLine(current, {
            ...rest,
            id: tempId,
            day: asOf,
            rank: bottomTodayRank(current),
            checkedAt: null,
          }),
        );
      });
      return { snapshot, tempId, editing: true };
    },
    onError: (_error, _routineId, context) => restoreTodayLists(qc, context?.snapshot),
    onSuccess: (id, _routineId, context) => {
      if (!userId || !context?.tempId || !id) return;
      mapTodayLists(qc, userId, (lines) => replaceTodayLineId(lines, context.tempId!, id));
    },
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

export type TodayRoutinePatch = {
  id: string;
  text?: string;
  days?: number;
  active?: boolean;
  rank?: string;
  /** The list order after a drag. Applied as-is so keys stay where they were dropped. */
  day?: string;
  scope?: 'yesterday' | 'today' | 'tomorrow';
  lines?: TodayLine[];
};

export function useUpdateTodayRoutine() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: TodayRoutinePatch) => {
      const patch: { text?: string; days?: number; active?: boolean; rank?: string } = {};
      if (input.text !== undefined) patch.text = input.text;
      if (input.days !== undefined) patch.days = input.days;
      if (input.active !== undefined) patch.active = input.active;
      if (input.rank !== undefined) patch.rank = input.rank;
      const { error } = await supabase.from('today_routines').update(patch).eq('id', input.id);
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        if (input.lines && input.day && input.scope) {
          qc.setQueryData(dayListKey(userId, input.day, input.scope), input.lines);
          return;
        }
        mapTodayLists(qc, userId, (lines) => {
          let next = withRoutinePatch(lines, input.id, {
            ...(input.text !== undefined ? { text: input.text } : {}),
            ...(input.days !== undefined ? { repeatDays: input.days, routineActive: input.active !== false } : {}),
            ...(input.active !== undefined ? { routineActive: input.active } : {}),
            ...(input.rank !== undefined ? { rank: input.rank } : {}),
          });
          if (input.active === false) next = withoutVirtualRoutine(next, input.id);
          if (input.days !== undefined && input.days > 0) {
            const days = input.days;
            next = next.filter((line) => {
              if (!line.virtual || line.routineId !== input.id) return true;
              return dayMatches(days, line.day);
            });
          }
          return next;
        });
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

/** Hide a line for its day. The task, its due date, and any routine stay as they are. */
export function useDismissTodayItem() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('dismiss_today_item', { p_item_id: id });
      if (error) throw error;
    },
    onMutate: async (id) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        mapTodayLists(qc, userId, (lines) => withoutTodayLine(lines, id));
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _id, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

/**
 * Take a routine off one day when it is still a preview and has no row.
 * The routine stays active. Undo is restore_today_item on the returned id.
 */
export function useSkipTodayRoutine() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: { routineId: string; day: string }) => {
      const { data, error } = await supabase.rpc('skip_today_routine', {
        p_routine_id: input.routineId,
        p_day: input.day,
      });
      if (error) throw error;
      return data;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        mapTodayLists(qc, userId, (lines) =>
          lines.filter((line) => !(line.virtual && line.routineId === input.routineId && line.day === input.day)),
        );
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

/** Put a dismissed line back on the day it was taken off. */
export function useRestoreTodayItem() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  const asOf = localToday();
  return useMutation({
    mutationFn: async (line: TodayLine) => {
      const { error } = await supabase.rpc('restore_today_item', { p_item_id: line.id });
      if (error) throw error;
    },
    onMutate: async (line) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        const key = dayQueryKey(userId, line.day, asOf);
        const current = qc.getQueryData<TodayLine[]>(key) ?? [];
        qc.setQueryData(key, insertTodayLine(current, line));
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _line, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

export function useDeleteTodayItem() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('delete_today_item', { p_item_id: id });
      if (error) throw error;
    },
    onMutate: async (id) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        mapTodayLists(qc, userId, (lines) => withoutTodayLine(lines, id));
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _id, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

export function useDismissTodaySuggestion(day: string) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (taskId: string) => {
      const { error } = await supabase.rpc('dismiss_today_suggestion', {
        p_day: day,
        p_task_id: taskId,
      });
      if (error) throw error;
    },
    onMutate: async (taskId) => {
      if (!userId) return { previous: undefined };
      const key = qk.todaySuggestions(userId, day);
      const previous = qc.getQueryData<TodaySuggestion[]>(key);
      if (previous) qc.setQueryData(key, withoutSuggestion(previous, taskId));
      return { previous };
    },
    onError: (_error, _taskId, context) => {
      if (!userId || !context?.previous) return;
      qc.setQueryData(qk.todaySuggestions(userId, day), context.previous);
    },
    onSettled: () => refresh(false),
  });
}

export type TodayActionDraft = {
  id: string;
  spaceId: string;
  spaceName: string;
  spaceColor: string;
  title: string;
};

/** Turn a plain line into a circle action and keep the line where it is. */
export function useConvertTodayItem() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: TodayActionDraft) => {
      const { data, error } = await supabase.rpc('convert_today_item_to_task', {
        p_item_id: input.id,
        p_space_id: input.spaceId,
      });
      if (error) throw error;
      return data;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, pendingTaskId: undefined, editing: false };
      const pendingTaskId = `pending-task:${input.id}`;
      const snapshot = await beginTodayEdit(qc, userId, () => {
        mapTodayLists(qc, userId, (lines) =>
          withLinePatch(lines, input.id, {
            taskId: pendingTaskId,
            taskTitle: input.title,
            text: null,
            spaceId: input.spaceId,
            spaceName: input.spaceName,
            spaceColor: input.spaceColor,
          }),
        );
      });
      return { snapshot, pendingTaskId, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSuccess: (taskId, _input, context) => {
      if (!userId || !context?.pendingTaskId || !taskId) return;
      mapTodayLists(qc, userId, (lines) =>
        lines.map((line) => (line.taskId === context.pendingTaskId ? { ...line, taskId } : line)),
      );
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['week-tasks'] });
      qc.invalidateQueries({ queryKey: qk.spaces });
    },
    onSettled: (_result, _error, _variables, context) => refresh(context?.editing === true),
  });
}

// ---------------------------------------------------------------------------
// Planner: focus picks, routine sections, guardrail stats

export type DayState = { pickedAt: string | null };

function dayStateKey(userId: string, day: string) {
  return ['today-day-state', userId, day] as const;
}

/** Per-day Planner state. picked_at means the Pick step is done for that day. */
export function useDayState(day: string, enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: dayStateKey(userId ?? '', day),
    enabled: !!userId && !!day && enabled,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<DayState> => {
      const { data, error } = await supabase
        .from('today_day_state')
        .select('picked_at')
        .eq('day', day)
        .maybeSingle();
      if (error) throw error;
      return { pickedAt: data?.picked_at ?? null };
    },
  });
}

function withDayPicks(
  lines: readonly TodayLine[],
  day: string,
  picks: readonly string[],
  ranks: Readonly<Record<string, string>>,
): TodayLine[] {
  const picked = new Set(picks);
  let changed = false;
  const next = lines.map((line) => {
    if (line.day !== day || line.routineId) return line;
    const focused = picked.has(line.id);
    const rank = ranks[line.id] ?? line.rank;
    if (Boolean(line.focused) === focused && rank === line.rank) return line;
    changed = true;
    return { ...line, focused, rank };
  });
  return changed ? next : (lines as TodayLine[]);
}

export type FocusPicksDraft = {
  day: string;
  /** Every line picked on the day after this change. Empty clears them. */
  picks: string[];
  /** New ranks for lines that rise to the top as they are picked. */
  ranks?: Record<string, string>;
};

/** Set the day's focus picks. Optimistic: the marks and new places show before the write lands. */
export function useSetFocusPicks() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: FocusPicksDraft) => {
      const ranks = input.ranks ?? {};
      const { error } = await supabase.rpc('set_focus_picks', {
        p_day: input.day,
        p_item_ids: input.picks,
        p_ranks: input.picks.map((id) => ranks[id] ?? ''),
      });
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, state: undefined, editing: false };
      const stateKey = dayStateKey(userId, input.day);
      const state = qc.getQueryData<DayState>(stateKey);
      const snapshot = await beginTodayEdit(qc, userId, () => {
        mapTodayLists(qc, userId, (lines) => {
          return withDayPicks(lines, input.day, input.picks, input.ranks ?? {});
        });
        if (input.picks.length > 0 && !state?.pickedAt) {
          qc.setQueryData<DayState>(stateKey, { pickedAt: new Date().toISOString() });
        }
      });
      return { snapshot, state, editing: true };
    },
    onError: (_error, input, context) => {
      restoreTodayLists(qc, context?.snapshot);
      if (userId && context) qc.setQueryData(dayStateKey(userId, input.day), context.state);
    },
    onSettled: (_result, _error, input, context) => {
      refresh(context?.editing === true);
      if (userId) void qc.invalidateQueries({ queryKey: dayStateKey(userId, input.day) });
    },
  });
}

export type RoutineDraft = {
  text: string;
  section: PlannerSection;
  days?: number;
};

/** Add a routine straight into the Morning or Evening section of a day. */
export function useAddTodayRoutine(day: string) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  const asOf = localToday();
  return useMutation({
    mutationFn: async (input: RoutineDraft) => {
      const { data, error } = await supabase.rpc('add_today_routine', {
        p_text: input.text,
        p_section: input.section,
        p_days: input.days ?? 127,
        p_day: day,
        p_as_of: asOf,
      });
      if (error) throw error;
      return data;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const days = input.days ?? 127;
      const snapshot = await beginTodayEdit(qc, userId, () => {
        if (!dayMatches(days, day)) return;
        const current = qc.getQueryData<TodayLine[]>(dayQueryKey(userId, day, asOf)) ?? [];
        const tempId = nextPendingLineId();
        placeOptimisticLine(qc, userId, day, asOf, {
          ...blankLine(day, tempId, bottomTodayRank(current), new Date().toISOString()),
          text: input.text,
          routineId: `pending-routine:${tempId}`,
          routineActive: true,
          repeatDays: days,
          section: input.section,
          virtual: day > asOf ? true : undefined,
        });
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => {
      refresh(context?.editing === true);
      if (userId) void qc.invalidateQueries({ queryKey: ['today-routines', userId] });
    },
  });
}

/** Move a routine between Morning and Evening. It lands at the bottom of the new section. */
export function useSetRoutineSection() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const refresh = useRefreshToday();
  return useMutation({
    mutationFn: async (input: { routineId: string; section: PlannerSection }) => {
      const { error } = await supabase.rpc('set_today_routine_section', {
        p_routine_id: input.routineId,
        p_section: input.section,
      });
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return { snapshot: undefined, editing: false };
      const snapshot = await beginTodayEdit(qc, userId, () => {
        mapTodayLists(qc, userId, (lines) => withRoutinePatch(lines, input.routineId, { section: input.section }));
      });
      return { snapshot, editing: true };
    },
    onError: (_error, _input, context) => restoreTodayLists(qc, context?.snapshot),
    onSettled: (_result, _error, _variables, context) => {
      refresh(context?.editing === true);
      if (userId) void qc.invalidateQueries({ queryKey: ['today-routines', userId] });
    },
  });
}

export type ActiveRoutine = {
  id: string;
  title: string;
  section: PlannerSection;
  days: number;
  rank: string;
};

/** Every active routine, for the one-time Morning/Evening review. */
export function useActiveRoutines(enabled: boolean) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['today-routines', userId ?? ''],
    enabled: !!userId && enabled,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<ActiveRoutine[]> => {
      const rows = await fetchActiveRoutines();
      return rows
        .map((row) => ({
          id: row.id,
          title: (one(row.task)?.title ?? row.text ?? '').trim() || 'Routine',
          section: toSection(row.section),
          days: row.days,
          rank: row.rank,
        }))
        .sort((a, b) => compareRank(a.rank, b.rank));
    },
  });
}

/** Tick times of routine rows over the last 60 days, grouped by routine. */
export async function fetchRoutineTickTimes(): Promise<Map<string, string[]>> {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('today_items')
    .select('routine_id, checked_at')
    .not('routine_id', 'is', null)
    .not('checked_at', 'is', null)
    .gte('checked_at', since);
  if (error) throw error;
  const byRoutine = new Map<string, string[]>();
  for (const row of data ?? []) {
    if (!row.routine_id || !row.checked_at) continue;
    const list = byRoutine.get(row.routine_id) ?? [];
    list.push(row.checked_at);
    byRoutine.set(row.routine_id, list);
  }
  return byRoutine;
}

export type FinishStatsRow = {
  sampleDays: number;
  p25: number | null;
  median: number | null;
  p75: number | null;
};

/** The guardrail's personal baseline for this kind of day. Fetched at most hourly. */
export function usePlannerFinishStats(day: string, enabled: boolean) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['planner-finish-stats', userId ?? '', day],
    enabled: !!userId && !!day && enabled,
    staleTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<FinishStatsRow> => {
      const { data, error } = await supabase.rpc('planner_finish_stats', { p_day: day });
      if (error) throw error;
      const row = (data ?? [])[0];
      const num = (value: number | string | null | undefined) =>
        value === null || value === undefined ? null : Number(value);
      return {
        sampleDays: row?.sample_days ?? 0,
        p25: num(row?.p25_done),
        median: num(row?.median_done),
        p75: num(row?.p75_done),
      };
    },
  });
}
