// User-scoped data access. Every query uses the caller's JWT, so existing
// RLS policies decide what they can see and change. move_task is the
// security-definer RPC from migration 0011.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { generateKeyBetween, generateNKeysBetween } from 'npm:fractional-indexing@3.2.0';

import {
  canManage,
  TroveError,
  type RepeatUnit,
  type Priority,
  type Circle,
  type AttachmentRecord,
  type AttachmentWrite,
  type CircleCreate,
  type InviteResult,
  type Member,
  type MoveResult,
  type Role,
  type Status,
  type TaskFilter,
  type TaskPatch,
  type AgentLogEntry,
  type HandoffRecord,
  type TaskRecord,
  type SubstepRecord,
  type TaskWrite,
  type GoalPatch,
  type GoalRecord,
  type GoalWrite,
  type NotePatch,
  type NoteRecord,
  type NoteWrite,
  type ProjectPatch,
  type ProjectRecord,
  type ProjectWrite,
  type FocusSessionEntry,
  type PlannerSection,
  type RoutineEntry,
  type TodayEntry,
  type TodaySuggestion,
  type TroveStore,
  maskToWeekdays,
  weekdayOfDate,
  taskMediaPath,
} from '../_shared/mcpTools.ts';
import { readEnv, userClient } from './auth.ts';
import { INVITE_LIMIT_PER_DAY } from '../_shared/inviteLimit.ts';
import { DEFAULT_SITE_URL, inviteUrl } from '../_shared/site.ts';

const TASK_SELECT =
  'id, title, description, status, priority, rank, due_date, space_id, project_id, external_id, repeat_unit, repeat_interval, repeat_weekday, recurrence_series_id, next_occurrence_at, substep_count, substep_done_count, created_at, updated_at, space:spaces(id,name), assignees:task_assignees(position, profile:profiles(id,display_name)), task_labels(label:labels(name)), latest_handoff:task_handoffs(id,from_user_id,to_user_id,status,note,created_at,from:profiles!task_handoffs_from_user_id_fkey(id,display_name),to:profiles!task_handoffs_to_user_id_fkey(id,display_name)), agent_log_entries(count)';

const AGENT_LOG_SELECT =
  'id, task_id, author_id, body, created_at, author:profiles!agent_log_entries_author_id_fkey(id,display_name)';

type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string | null;
  rank: string;
  due_date: string | null;
  space_id: string;
  project_id: string | null;
  external_id: string | null;
  repeat_unit: string | null;
  repeat_interval: number | null;
  repeat_weekday: number | null;
  recurrence_series_id: string | null;
  next_occurrence_at?: string | null;
  substep_count?: number | null;
  substep_done_count?: number | null;
  created_at: string;
  updated_at: string;
  space: { id: string; name: string } | { id: string; name: string }[] | null;
  assignees:
    | {
        position?: number | null;
        profile:
          | { id: string; display_name: string | null }
          | { id: string; display_name: string | null }[]
          | null;
      }[]
    | null;
  task_labels: { label: { name: string } | { name: string }[] | null }[] | null;
  latest_handoff: HandoffJoin | HandoffJoin[] | null;
  agent_log_entries: { count: number }[] | { count: number } | null;
};

type ProfileJoin = { id: string; display_name: string | null };

type HandoffJoin = {
  id: string;
  from_user_id: string | null;
  to_user_id: string | null;
  status: string;
  note: string | null;
  created_at: string;
  from: ProfileJoin | ProfileJoin[] | null;
  to: ProfileJoin | ProfileJoin[] | null;
};

export async function supabaseStore(userId: string, accessToken: string): Promise<TroveStore> {
  const db = userClient(readEnv(), accessToken);

  return {
    userId,
    listCircles: (options) => listCircles(db, userId, options),
    listMembers: (circleId) => listMembers(db, circleId),
    listProjects: (filter) => listProjects(db, filter),
    createProject: (input) => createProject(db, userId, input),
    updateProject: (id, patch) => updateProject(db, id, patch),
    setMemberProjects: (input) => setMemberProjects(db, input),
    listTasks: (filter) => listTasks(db, filter),
    getTask: (id) => getTask(db, id),
    handoffTask: (input) => handoffTask(db, input),
    addAgentLogEntry: (taskId, body) => addAgentLogEntry(db, taskId, body),
    listAgentLog: (taskId, limit) => listAgentLog(db, taskId, limit),
    listSubsteps: (taskId) => listSubsteps(db, taskId),
    getSubstep: (substepId) => getSubstep(db, substepId),
    setSubstepDone: (substepId, done) => setSubstepDone(db, substepId, done),
    findByExternalId: (externalId) => findByExternalId(db, userId, externalId),
    insertTask: (input) => insertTask(db, userId, input),
    updateTask: (id, patch) => updateTask(db, userId, id, patch),
    moveTask: (taskId, targetCircleId) => moveTask(db, taskId, targetCircleId),
    createInvite: (input) => createInvite(db, userId, input),
    countRecentInvites: () => countRecentInvites(db),
    createCircle: (input) => createCircle(db, userId, input),
    addTaskAttachment: (input) => addTaskAttachment(db, userId, input),
    ensureToday: (day) => ensureToday(db, day),
    listToday: (day) => listToday(db, userId, day),
    listTodayPlan: (day) => listTodayPlan(db, userId, day),
    addTodayItem: (input) => addTodayItem(db, input),
    dismissTodayItem: (itemId) => dismissTodayItem(db, itemId),
    restoreTodayItem: (itemId) => restoreTodayItem(db, itemId),
    moveTodayItem: (input) => moveTodayItem(db, input),
    listOpenPast: (day) => listOpenPast(db, userId, day),
    checkTodayItem: (input) => checkTodayItem(db, input),
    listTodaySuggestions: (input) => listTodaySuggestions(db, input),
    dismissTodaySuggestion: (input) => dismissTodaySuggestion(db, input),
    convertTodayItem: (input) => convertTodayItem(db, input),
    dayPicked: (day) => dayPicked(db, userId, day),
    setTodayPicks: (input) => setTodayPicks(db, userId, input),
    createRoutine: (input) => createRoutine(db, input),
    listRoutines: () => listRoutines(db, userId),
    listFocusSessions: (input) => listFocusSessions(db, userId, input),
    addInboxItem: (input) => addInboxItem(db, input),
    listGoals: (filter) => listGoals(db, filter),
    insertGoal: (input) => insertGoal(db, userId, input),
    updateGoal: (id, patch) => updateGoal(db, id, patch),
    setGoalProjects: (goalId, projectIds) => setGoalProjects(db, goalId, projectIds),
    listNotes: (filter) => listNotes(db, filter),
    getNote: (id) => getNote(db, id),
    insertNote: (input) => insertNote(db, userId, input),
    updateNote: (id, patch) => updateNoteRow(db, id, patch),
    deleteNote: (id) => deleteNoteRow(db, id),
  };
}

const NOTE_SELECT = 'id, space_id, created_by, title, body, pinned, created_at, updated_at';

type NoteRow = {
  id: string;
  space_id: string;
  created_by: string | null;
  title: string;
  body: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
};

function noteRecord(row: NoteRow): NoteRecord {
  return {
    id: row.id,
    circle_id: row.space_id,
    title: row.title,
    body: row.body,
    pinned: row.pinned,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function listNotes(db: SupabaseClient, filter?: { circleId?: string }): Promise<NoteRecord[]> {
  let query = db
    .from('notes')
    .select(NOTE_SELECT)
    .order('pinned', { ascending: false })
    .order('updated_at', { ascending: false });
  if (filter?.circleId) query = query.eq('space_id', filter.circleId);
  const { data, error } = await query;
  throwIf(error);
  return ((data ?? []) as NoteRow[]).map(noteRecord);
}

async function getNote(db: SupabaseClient, id: string): Promise<NoteRecord | null> {
  const { data, error } = await db.from('notes').select(NOTE_SELECT).eq('id', id).maybeSingle();
  throwIf(error);
  return data ? noteRecord(data as NoteRow) : null;
}

async function insertNote(db: SupabaseClient, userId: string, input: NoteWrite): Promise<NoteRecord> {
  const id = crypto.randomUUID();
  const { error } = await db.from('notes').insert({
    id,
    space_id: input.circleId,
    created_by: userId,
    title: input.title,
    body: input.body,
    pinned: input.pinned,
  });
  throwIf(error);
  const note = await getNote(db, id);
  if (!note) throw new TroveError('Note not found');
  return note;
}

async function updateNoteRow(db: SupabaseClient, id: string, patch: NotePatch): Promise<NoteRecord | null> {
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.body !== undefined) row.body = patch.body;
  if (patch.pinned !== undefined) row.pinned = patch.pinned;
  const { error } = await db.from('notes').update(row).eq('id', id);
  throwIf(error);
  return getNote(db, id);
}

async function deleteNoteRow(db: SupabaseClient, id: string): Promise<boolean> {
  const { error, count } = await db.from('notes').delete({ count: 'exact' }).eq('id', id);
  throwIf(error);
  return (count ?? 0) > 0;
}

const GOAL_SELECT =
  'id, space_id, user_id, title, description, result_kind, outcome, target_value, current_value, unit, number_format, achieved_at, created_at, updated_at, goal_projects(project_id)';

type GoalRow = {
  id: string;
  space_id: string | null;
  user_id: string;
  title: string;
  description: string | null;
  result_kind: string;
  outcome: string | null;
  target_value: number | string | null;
  current_value: number | string;
  unit: string | null;
  number_format: string;
  achieved_at: string | null;
  created_at: string;
  updated_at: string;
  goal_projects: { project_id: string }[] | null;
};

function goalRecord(row: GoalRow): GoalRecord {
  const format =
    row.number_format === 'currency' || row.number_format === 'percent' ? row.number_format : 'plain';
  return {
    id: row.id,
    circle_id: row.space_id,
    title: row.title,
    description: row.description,
    result_kind: row.result_kind === 'number' ? 'number' : 'outcome',
    outcome: row.outcome,
    target_value: row.target_value === null ? null : Number(row.target_value),
    current_value: Number(row.current_value),
    unit: row.unit,
    number_format: format,
    achieved_at: row.achieved_at,
    created_by: row.user_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    project_ids: (row.goal_projects ?? []).map((link) => link.project_id),
  };
}

async function listGoals(db: SupabaseClient, filter?: { circleId?: string }): Promise<GoalRecord[]> {
  let query = db.from('goals').select(GOAL_SELECT).order('created_at', { ascending: false });
  if (filter?.circleId) query = query.eq('space_id', filter.circleId);
  const { data, error } = await query;
  throwIf(error);
  return ((data ?? []) as unknown as GoalRow[]).map(goalRecord);
}

async function getGoal(db: SupabaseClient, id: string): Promise<GoalRecord | null> {
  const { data, error } = await db.from('goals').select(GOAL_SELECT).eq('id', id).maybeSingle();
  throwIf(error);
  return data ? goalRecord(data as unknown as GoalRow) : null;
}

async function insertGoal(db: SupabaseClient, userId: string, input: GoalWrite): Promise<GoalRecord> {
  const id = crypto.randomUUID();
  const { error } = await db.from('goals').insert({
    id,
    user_id: userId,
    space_id: input.circleId,
    title: input.title,
    description: input.description,
    result_kind: input.resultKind,
    outcome: input.outcome,
    target_value: input.targetValue,
    current_value: input.currentValue,
    unit: input.unit,
    number_format: input.numberFormat,
  });
  throwIf(error);
  const goal = await getGoal(db, id);
  if (!goal) throw new TroveError('Goal not found');
  return goal;
}

async function updateGoal(db: SupabaseClient, id: string, patch: GoalPatch): Promise<GoalRecord | null> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.circleId !== undefined) row.space_id = patch.circleId;
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.outcome !== undefined) row.outcome = patch.outcome;
  if (patch.targetValue !== undefined) row.target_value = patch.targetValue;
  if (patch.currentValue !== undefined) row.current_value = patch.currentValue;
  if (patch.unit !== undefined) row.unit = patch.unit;
  if (patch.numberFormat !== undefined) row.number_format = patch.numberFormat;
  if (patch.achieved === true) row.achieved_at = new Date().toISOString();
  if (patch.achieved === false) row.achieved_at = null;
  const { error } = await db.from('goals').update(row).eq('id', id);
  throwIf(error);
  return getGoal(db, id);
}

async function setGoalProjects(db: SupabaseClient, goalId: string, projectIds: string[]): Promise<void> {
  const { data, error } = await db.from('goal_projects').select('project_id').eq('goal_id', goalId);
  throwIf(error);
  const existing = new Set((data ?? []).map((row: { project_id: string }) => row.project_id));
  const wanted = new Set(projectIds);
  const remove = [...existing].filter((id) => !wanted.has(id));
  const add = projectIds.filter((id) => !existing.has(id));
  if (remove.length > 0) {
    const { error: deleteError } = await db
      .from('goal_projects')
      .delete()
      .eq('goal_id', goalId)
      .in('project_id', remove);
    throwIf(deleteError);
  }
  if (add.length > 0) {
    const { error: insertError } = await db
      .from('goal_projects')
      .insert(add.map((projectId) => ({ goal_id: goalId, project_id: projectId })));
    throwIf(insertError);
  }
}

async function addInboxItem(
  db: SupabaseClient,
  input: { text: string; source: string | null },
): Promise<string> {
  const { data, error } = await db.rpc('add_inbox_item', {
    p_text: input.text,
    p_source: input.source,
  });
  throwIf(error);
  return data as string;
}

async function listCircles(
  db: SupabaseClient,
  userId: string,
  options?: { includeOpenCounts?: boolean },
): Promise<Circle[]> {
  const { data: memberships, error } = await db
    .from('space_members')
    .select('role, space:spaces(id,name,color,is_default)')
    .eq('user_id', userId);
  throwIf(error);

  const counts = options?.includeOpenCounts ? await openTaskCounts(db) : new Map<string, number>();

  const circles: Circle[] = [];
  for (const membership of memberships ?? []) {
    const space = one(membership.space as TaskRow['space']);
    if (!space) continue;
    circles.push({
      id: space.id,
      name: space.name,
      color: 'color' in space && typeof space.color === 'string' ? space.color : 'sage',
      role: membership.role as Role,
      is_personal: Boolean((space as { is_default?: boolean }).is_default),
      open_task_count: counts.get(space.id) ?? 0,
    });
  }

  circles.sort((a, b) => {
    if (a.is_personal !== b.is_personal) return a.is_personal ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return circles;
}

async function openTaskCounts(db: SupabaseClient): Promise<Map<string, number>> {
  const { data, error } = await db.rpc('open_task_counts');
  throwIf(error);
  const counts = new Map<string, number>();
  for (const row of (data ?? []) as { space_id: string; open_count: number | string }[]) {
    counts.set(row.space_id, Number(row.open_count));
  }
  return counts;
}

async function listMembers(db: SupabaseClient, circleId: string): Promise<Member[]> {
  const { data, error } = await db
    .from('space_members')
    .select('user_id, role, is_agent, profile:profiles(display_name)')
    .eq('space_id', circleId)
    .order('created_at', { ascending: true });
  throwIf(error);
  return (data ?? []).map((row) => {
    const profile = one(row.profile as { display_name: string | null } | { display_name: string | null }[] | null);
    return {
      user_id: row.user_id,
      display_name: profile?.display_name ?? null,
      role: row.role as Role,
      is_agent: Boolean(row.is_agent),
    };
  });
}

async function listTasks(db: SupabaseClient, filter: TaskFilter): Promise<TaskRecord[]> {
  let assignedIds: string[] | undefined;
  if (filter.assigneeId) {
    const { data: links, error: linkError } = await db
      .from('task_assignees')
      .select('task_id')
      .eq('user_id', filter.assigneeId);
    throwIf(linkError);
    assignedIds = [...new Set((links ?? []).map((link) => link.task_id as string))];
    if (assignedIds.length === 0) return [];
  }

  let query = taskSelect(db);
  if (assignedIds) query = query.in('id', assignedIds);
  if (filter.circleId) query = query.eq('space_id', filter.circleId);
  if (filter.projectId) query = query.eq('project_id', filter.projectId);
  if (filter.status) query = query.eq('status', filter.status);
  if (filter.dueOn) query = query.eq('due_date', filter.dueOn);
  if (filter.dueBefore) query = query.lte('due_date', filter.dueBefore);
  if (filter.dueAfter) query = query.gte('due_date', filter.dueAfter);
  const { data, error } = await query
    .order('rank', { ascending: false })
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('position', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(filter.limit);
  throwIf(error);
  return (data ?? []).map((row) => toTask(row as unknown as TaskRow));
}

async function getTask(db: SupabaseClient, id: string): Promise<TaskRecord | null> {
  const { data, error } = await taskSelect(db).eq('id', id).maybeSingle();
  throwIf(error);
  return data ? toTask(data as unknown as TaskRow) : null;
}

function taskSelect(db: SupabaseClient) {
  return db
    .from('tasks')
    .select(TASK_SELECT)
    .order('created_at', { referencedTable: 'task_handoffs', ascending: false })
    .limit(1, { referencedTable: 'task_handoffs' });
}

async function handoffTask(
  db: SupabaseClient,
  input: {
    taskId: string;
    toUserId: string;
    status: 'todo' | 'in_progress' | null;
    note: string | null;
  },
): Promise<TaskRecord> {
  const { error } = await db.rpc('handoff_task', {
    p_task_id: input.taskId,
    p_to_user_id: input.toUserId,
    p_status: input.status,
    p_note: input.note,
  });
  throwIf(error);
  const task = await getTask(db, input.taskId);
  if (!task) throw new TroveError('Task not found');
  return task;
}

async function addAgentLogEntry(db: SupabaseClient, taskId: string, body: string): Promise<AgentLogEntry> {
  const { data, error } = await db.rpc('add_agent_log_entry', {
    p_task_id: taskId,
    p_body: body,
  });
  throwIf(error);
  const id = (data as { id?: string } | null)?.id;
  if (!id) throw new TroveError('Could not write the agent log');
  const entries = await listAgentLog(db, taskId, 20);
  const entry = entries.find((row) => row.id === id);
  if (entry) return entry;
  const row = data as {
    id: string;
    task_id: string;
    author_id: string | null;
    body: string;
    created_at: string;
  };
  return {
    id: row.id,
    task_id: row.task_id,
    author_id: row.author_id,
    author_name: null,
    body: row.body,
    created_at: row.created_at,
  };
}

async function listAgentLog(db: SupabaseClient, taskId: string, limit: number): Promise<AgentLogEntry[]> {
  const { data, error } = await db
    .from('agent_log_entries')
    .select(AGENT_LOG_SELECT)
    .eq('task_id', taskId)
    .order('created_at', { ascending: false })
    .limit(limit);
  throwIf(error);
  return (data ?? []).map((row) => {
    const record = row as {
      id: string;
      task_id: string;
      author_id: string | null;
      body: string;
      created_at: string;
      author: ProfileJoin | ProfileJoin[] | null;
    };
    const author = one(record.author);
    return {
      id: record.id,
      task_id: record.task_id,
      author_id: record.author_id,
      author_name: author?.display_name ?? null,
      body: record.body,
      created_at: record.created_at,
    };
  });
}

const SUBSTEP_SELECT =
  'id, task_id, title, instruction, done, done_at, position, created_at, media:task_substep_media(id, path, media_type, created_at)';

type SubstepRow = {
  id: string;
  task_id: string;
  title: string;
  instruction: string | null;
  done: boolean;
  done_at: string | null;
  position: number;
  created_at: string;
  media: { id: string; path: string; media_type: string; created_at: string }[] | null;
};

async function toSubsteps(db: SupabaseClient, rows: SubstepRow[]): Promise<SubstepRecord[]> {
  const paths = [...new Set(rows.flatMap((row) => (row.media ?? []).map((item) => item.path)))];
  const urlByPath = new Map<string, string | null>();
  if (paths.length > 0) {
    const { data } = await db.storage.from('task-media').createSignedUrls(paths, 60 * 60);
    for (const item of data ?? []) if (item.path) urlByPath.set(item.path, item.signedUrl);
  }
  return [...rows]
    .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
    .map((row) => ({
      id: row.id,
      task_id: row.task_id,
      title: row.title,
      instruction: row.instruction,
      done: row.done,
      done_at: row.done_at,
      position: row.position,
      media: [...(row.media ?? [])]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((item) => ({
          id: item.id,
          media_type: item.media_type === 'video' ? ('video' as const) : ('image' as const),
          url: urlByPath.get(item.path) ?? null,
        })),
    }));
}

async function listSubsteps(db: SupabaseClient, taskId: string): Promise<SubstepRecord[]> {
  const { data, error } = await db.from('task_substeps').select(SUBSTEP_SELECT).eq('task_id', taskId);
  throwIf(error);
  return toSubsteps(db, (data ?? []) as unknown as SubstepRow[]);
}

async function getSubstep(db: SupabaseClient, substepId: string): Promise<SubstepRecord | null> {
  const { data, error } = await db.from('task_substeps').select(SUBSTEP_SELECT).eq('id', substepId).maybeSingle();
  throwIf(error);
  if (!data) return null;
  const [step] = await toSubsteps(db, [data as unknown as SubstepRow]);
  return step ?? null;
}

async function setSubstepDone(db: SupabaseClient, substepId: string, done: boolean): Promise<SubstepRecord | null> {
  const { data, error } = await db
    .from('task_substeps')
    .update({ done })
    .eq('id', substepId)
    .select(SUBSTEP_SELECT)
    .maybeSingle();
  throwIf(error);
  if (!data) return null;
  const [step] = await toSubsteps(db, [data as unknown as SubstepRow]);
  return step ?? null;
}

async function findByExternalId(
  db: SupabaseClient,
  userId: string,
  externalId: string,
): Promise<TaskRecord | null> {
  const { data, error } = await db
    .from('tasks')
    .select(TASK_SELECT)
    .eq('created_by', userId)
    .eq('external_id', externalId)
    .order('created_at', { referencedTable: 'task_handoffs', ascending: false })
    .limit(1, { referencedTable: 'task_handoffs' })
    .maybeSingle();
  throwIf(error);
  return data ? toTask(data as unknown as TaskRow) : null;
}

async function insertTask(db: SupabaseClient, userId: string, input: TaskWrite): Promise<TaskRecord> {
  const ranks = await ranksInCircle(db, input.circleId);
  const { data, error } = await db
    .from('tasks')
    .insert({
      space_id: input.circleId,
      title: input.title,
      description: input.notes,
      status: input.status,
      priority: input.priority,
      rank: rankForPriority(input.priority, ranks),
      due_date: input.dueDate,
      project_id: input.projectId,
      external_id: input.externalId,
      created_by: userId,
      position: input.position,
      repeat_unit: input.repeatUnit,
      repeat_interval: input.repeatInterval,
      repeat_weekday: input.repeatWeekday,
    })
    .select(TASK_SELECT)
    .single();
  if (error) {
    if (error.code === '23505' && input.externalId) {
      const existing = await findByExternalId(db, userId, input.externalId);
      if (existing) return existing;
      throw new TroveError('A task with this external_id already exists but is not visible to you.');
    }
    throwIf(error);
  }
  const task = toTask(data as unknown as TaskRow);
  if (input.tags.length) await replaceTags(db, task.id, task.circle_id, input.tags);
  if (input.assigneeIds.length) await replaceAssignees(db, task.id, input.assigneeIds);
  return (await getTask(db, task.id)) ?? task;
}

async function updateTask(
  db: SupabaseClient,
  userId: string,
  id: string,
  patch: TaskPatch,
): Promise<TaskRecord | null> {
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.notes !== undefined) row.description = patch.notes;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.priority !== undefined) {
    const current = await getTask(db, id);
    if (!current) return null;
    row.priority = patch.priority;
    // Rank is the circle's shared order. Members may label a task with a
    // priority, but only an owner or admin may move it.
    if (canManage((await roleInCircle(db, userId, current.circle_id)) ?? undefined)) {
      const ranks = (await ranksInCircle(db, current.circle_id)).filter((rank) => rank !== current.rank);
      row.rank = rankForPriority(patch.priority, ranks);
    }
  }
  if (patch.dueDate !== undefined) row.due_date = patch.dueDate;
  if (patch.projectId !== undefined) row.project_id = patch.projectId;
  if (patch.repeatUnit !== undefined) {
    row.repeat_unit = patch.repeatUnit;
    row.repeat_interval = patch.repeatInterval ?? 1;
    row.repeat_weekday = patch.repeatWeekday ?? null;
  }

  if (Object.keys(row).length) {
    const { error } = await db.from('tasks').update(row).eq('id', id);
    throwIf(error);
  }

  if (patch.tags) {
    const current = await getTask(db, id);
    if (!current) return null;
    await replaceTags(db, id, current.circle_id, patch.tags);
  }

  if (patch.assigneeIds !== undefined) await replaceAssignees(db, id, patch.assigneeIds);

  return getTask(db, id);
}

async function replaceAssignees(db: SupabaseClient, taskId: string, userIds: string[]): Promise<void> {
  const { error } = await db.rpc('set_task_assignees', {
    p_task_id: taskId,
    p_user_ids: userIds,
  });
  throwIf(error);
}

async function moveTask(db: SupabaseClient, taskId: string, targetCircleId: string): Promise<MoveResult> {
  const { data, error } = await db.rpc('move_task', {
    p_task_id: taskId,
    p_target_space_id: targetCircleId,
  });
  throwIf(error);
  const payload = data as {
    task_id?: string;
    source_space_id?: string;
    target_space_id?: string;
    assignee_cleared?: boolean;
    already_there?: boolean;
    tags_removed?: number;
  };
  const task = await getTask(db, taskId);
  if (!task) throw new TroveError('Task not found');
  return {
    task_id: payload.task_id ?? task.id,
    source_circle_id: payload.source_space_id ?? task.circle_id,
    target_circle_id: payload.target_space_id ?? targetCircleId,
    assignee_cleared: Boolean(payload.assignee_cleared),
    already_there: Boolean(payload.already_there),
    tags_removed: payload.tags_removed ?? 0,
    task,
  };
}

const TASK_MEDIA_BUCKET = 'task-media';

async function createCircle(db: SupabaseClient, userId: string, input: CircleCreate): Promise<Circle> {
  // Same insert as src/data/spaces.ts useCreateSpace: client id, no returning
  // read. on_space_created adds the owner membership. is_default stays false,
  // so this is never a second personal circle.
  const id = crypto.randomUUID();
  const { error } = await db.from('spaces').insert({
    id,
    name: input.name,
    color: input.color,
    owner_id: userId,
  });
  throwIf(error);

  const { data, error: readError } = await db
    .from('space_members')
    .select('role, space:spaces(id,name,color,is_default)')
    .eq('space_id', id)
    .eq('user_id', userId)
    .maybeSingle();
  throwIf(readError);
  const space = one(
    data?.space as { id: string; name: string; color?: string; is_default?: boolean } | {
      id: string;
      name: string;
      color?: string;
      is_default?: boolean;
    }[] | null,
  );
  if (!data || !space || data.role !== 'owner') {
    throw new TroveError('Circle was created but you were not added as the owner.');
  }
  return {
    id: space.id,
    name: space.name,
    color: typeof space.color === 'string' ? space.color : input.color,
    role: 'owner',
    is_personal: Boolean(space.is_default),
    open_task_count: 0,
  };
}

async function addTaskAttachment(
  db: SupabaseClient,
  userId: string,
  input: AttachmentWrite,
): Promise<AttachmentRecord> {
  const path = taskMediaPath(input.spaceId, input.taskId, input.extension, crypto.randomUUID());
  const body = input.bytes.buffer.slice(
    input.bytes.byteOffset,
    input.bytes.byteOffset + input.bytes.byteLength,
  ) as ArrayBuffer;
  const { error: uploadError } = await db.storage.from(TASK_MEDIA_BUCKET).upload(path, body, {
    contentType: input.contentType,
    upsert: false,
  });
  throwIf(uploadError);

  const { data, error } = await db
    .from('task_attachments')
    .insert({
      task_id: input.taskId,
      space_id: input.spaceId,
      path,
      media_type: input.mediaType,
      created_by: userId,
    })
    .select('id, created_at')
    .single();
  if (error || !data) {
    await db.storage.from(TASK_MEDIA_BUCKET).remove([path]);
    throwIf(error);
    throw new TroveError('The file was uploaded but the attachment row was not saved.');
  }
  return {
    id: data.id,
    task_id: input.taskId,
    circle_id: input.spaceId,
    path,
    media_type: input.mediaType,
    content_type: input.contentType,
    byte_length: input.bytes.byteLength,
    created_at: data.created_at,
  };
}

async function countRecentInvites(db: SupabaseClient): Promise<number> {
  const { data, error } = await db.rpc('recent_invite_count');
  if (error) {
    // Migration 0024 is not applied yet. The email function still skips sends
    // over the daily cap, and the insert trigger enforces it once deployed.
    if (error.code === 'PGRST202' || /recent_invite_count/i.test(error.message)) {
      console.warn('recent_invite_count is not deployed; the invite cap is not checked before insert');
      return 0;
    }
    throw new TroveError(error.message);
  }
  return typeof data === 'number' ? data : Number(data ?? 0);
}

async function listProjects(
  db: SupabaseClient,
  filter?: { circleId?: string; includeArchived?: boolean },
): Promise<ProjectRecord[]> {
  let query = db
    .from('projects')
    .select('id, space_id, name, color, description, rank, archived_at, created_at, updated_at')
    .order('rank', { ascending: false })
    .order('name', { ascending: true });
  if (filter?.circleId) query = query.eq('space_id', filter.circleId);
  if (!filter?.includeArchived) query = query.is('archived_at', null);
  const { data, error } = await query;
  throwIf(error);
  const rows = (data ?? []) as {
    id: string;
    space_id: string;
    name: string;
    color: string;
    description: string | null;
    rank: string;
    archived_at: string | null;
    created_at: string;
    updated_at: string;
  }[];
  const ids = rows.map((row) => row.id);
  const members = new Map<string, string[]>();
  if (ids.length > 0) {
    const { data: links, error: linkError } = await db
      .from('project_members')
      .select('project_id, user_id')
      .in('project_id', ids);
    throwIf(linkError);
    for (const link of links ?? []) {
      const list = members.get(link.project_id) ?? [];
      list.push(link.user_id);
      members.set(link.project_id, list);
    }
  }
  return rows.map((row) => ({
    id: row.id,
    circle_id: row.space_id,
    name: row.name,
    color: row.color,
    description: row.description,
    rank: row.rank,
    archived_at: row.archived_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    member_ids: members.get(row.id) ?? [],
  }));
}

async function createProject(
  db: SupabaseClient,
  userId: string,
  input: ProjectWrite,
): Promise<ProjectRecord> {
  // A separate read: the creator trigger runs after insert, and RETURNING
  // cannot see a project a limited member was just added to.
  const id = crypto.randomUUID();
  const { error } = await db.from('projects').insert({
    id,
    space_id: input.circleId,
    name: input.name,
    color: input.color,
    description: input.description,
    created_by: userId,
  });
  throwIf(error);
  const projects = await listProjects(db, { circleId: input.circleId, includeArchived: true });
  const project = projects.find((item) => item.id === id);
  if (!project) throw new TroveError('Project not found');
  return project;
}

async function updateProject(
  db: SupabaseClient,
  id: string,
  patch: ProjectPatch,
): Promise<ProjectRecord | null> {
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.color !== undefined) row.color = patch.color;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.archived === true) row.archived_at = new Date().toISOString();
  if (patch.archived === false) row.archived_at = null;
  if (Object.keys(row).length > 0) {
    const { error } = await db.from('projects').update(row).eq('id', id);
    throwIf(error);
  }
  const projects = await listProjects(db, { includeArchived: true });
  return projects.find((item) => item.id === id) ?? null;
}

async function setMemberProjects(
  db: SupabaseClient,
  input: { circleId: string; userId: string; projectIds: string[] },
): Promise<void> {
  const { error } = await db.rpc('set_member_projects', {
    p_space_id: input.circleId,
    p_user_id: input.userId,
    p_project_ids: input.projectIds,
  });
  throwIf(error);
}

async function createInvite(
  db: SupabaseClient,
  userId: string,
  input: {
    circleId: string;
    email: string;
    role: 'admin' | 'member' | 'viewer';
    isAgent?: boolean;
    projectIds?: string[];
  },
): Promise<InviteResult> {
  const { data, error } = await db
    .from('invites')
    .insert({
      space_id: input.circleId,
      email: input.email,
      role: input.role,
      invited_by: userId,
      is_agent: input.isAgent === true,
    })
    .select('id, email, role, token, expires_at, space_id, is_agent')
    .single();
  if (error?.code === '23505') {
    throw new TroveError('An invite is already pending for that email in this circle.');
  }
  if (error?.message?.includes(`${INVITE_LIMIT_PER_DAY} invites`)) {
    throw new TroveError(
      `You can send ${INVITE_LIMIT_PER_DAY} invites in 24 hours. This one was not created, and no email was sent. Try again later.`,
    );
  }
  throwIf(error);
  const projectIds = [...new Set(input.projectIds ?? [])];
  if (projectIds.length > 0) {
    const { error: linkError } = await db
      .from('invite_projects')
      .insert(projectIds.map((projectId) => ({ invite_id: data.id, project_id: projectId })));
    throwIf(linkError);
  }
  return {
    id: data.id,
    circle_id: data.space_id,
    email: data.email,
    role: data.role as InviteResult['role'],
    is_agent: Boolean(data.is_agent),
    token: data.token,
    expires_at: data.expires_at,
    url: inviteUrl(data.token, Deno.env.get('TROVE_SITE_URL') ?? DEFAULT_SITE_URL),
  };
}

async function replaceTags(db: SupabaseClient, taskId: string, circleId: string, tags: string[]): Promise<void> {
  const { error: deleteError } = await db.from('task_labels').delete().eq('task_id', taskId);
  throwIf(deleteError);
  if (!tags.length) return;

  const { data: existing, error } = await db.from('labels').select('id, name').eq('space_id', circleId);
  throwIf(error);
  const byName = new Map((existing ?? []).map((label) => [label.name.toLowerCase(), label.id]));
  const labelIds: string[] = [];

  for (const tag of tags) {
    const key = tag.toLowerCase();
    let labelId = byName.get(key);
    if (!labelId) {
      const { data: created, error: insertError } = await db
        .from('labels')
        .insert({ space_id: circleId, name: tag, color: 'sage' })
        .select('id')
        .single();
      throwIf(insertError);
      labelId = created.id;
      byName.set(key, labelId);
    }
    labelIds.push(labelId);
  }

  const { error: linkError } = await db
    .from('task_labels')
    .insert(labelIds.map((labelId) => ({ task_id: taskId, label_id: labelId })));
  throwIf(linkError);
}

function assigneesOf(links: TaskRow['assignees']): TaskRecord['assignees'] {
  const people = (links ?? []).flatMap((link) => {
    const profile = one(link.profile);
    if (!profile) return [];
    return [{ user_id: profile.id, display_name: profile.display_name, position: link.position ?? 0 }];
  });
  people.sort((a, b) => a.position - b.position || a.user_id.localeCompare(b.user_id));
  return people.map(({ user_id, display_name }) => ({ user_id, display_name }));
}

function toTask(row: TaskRow): TaskRecord {
  const space = one(row.space);
  const assignees = assigneesOf(row.assignees);
  const primary = assignees[0] ?? null;
  const tags = (row.task_labels ?? []).flatMap((link) => {
    const label = one(link.label);
    return label?.name ? [label.name] : [];
  });
  return {
    id: row.id,
    title: row.title,
    notes: row.description,
    status: row.status as Status,
    priority: (row.priority as TaskRecord['priority']) ?? null,
    rank: row.rank,
    due_date: row.due_date,
    circle_id: row.space_id,
    circle_name: space?.name ?? '',
    project_id: row.project_id ?? null,
    assignee_id: primary?.user_id ?? null,
    assignee_name: primary?.display_name ?? null,
    assignees,
    tags,
    external_id: row.external_id,
    repeat_unit: isRepeatUnit(row.repeat_unit) ? row.repeat_unit : null,
    repeat_interval:
      typeof row.repeat_interval === 'number' && Number.isInteger(row.repeat_interval) ? row.repeat_interval : 1,
    repeat_weekday: typeof row.repeat_weekday === 'number' ? row.repeat_weekday : null,
    recurrence_series_id: row.recurrence_series_id ?? null,
    next_occurrence_at: row.next_occurrence_at ?? null,
    latest_handoff: readLatestHandoff(row.latest_handoff),
    agent_log_count: readLogCount(row.agent_log_entries),
    substep_count: row.substep_count ?? 0,
    substep_done_count: row.substep_done_count ?? 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function readLogCount(raw: TaskRow['agent_log_entries']): number {
  const row = Array.isArray(raw) ? raw[0] : raw;
  return typeof row?.count === 'number' ? row.count : 0;
}

function readLatestHandoff(raw: TaskRow['latest_handoff']): HandoffRecord | null {
  const rows = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const row = [...rows].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0))[0];
  if (!row) return null;
  const from = one(row.from);
  const to = one(row.to);
  return {
    id: row.id,
    from_user_id: row.from_user_id,
    from_name: from?.display_name ?? null,
    to_user_id: row.to_user_id,
    to_name: to?.display_name ?? null,
    status: row.status === 'in_progress' ? 'in_progress' : 'todo',
    note: row.note,
    created_at: row.created_at,
  };
}

async function roleInCircle(
  db: SupabaseClient,
  userId: string,
  spaceId: string,
): Promise<Role | null> {
  const { data, error } = await db
    .from('space_members')
    .select('role')
    .eq('space_id', spaceId)
    .eq('user_id', userId)
    .maybeSingle();
  throwIf(error);
  return (data?.role as Role | undefined) ?? null;
}

async function ranksInCircle(db: SupabaseClient, spaceId: string): Promise<string[]> {
  const { data, error } = await db.from('tasks').select('rank').eq('space_id', spaceId);
  throwIf(error);
  return (data ?? [])
    .map((row) => (row as { rank?: string | null }).rank ?? '')
    .filter((rank) => rank.length > 0);
}

/** Same placement as src/lib/rank.ts. Ranks are the whole circle, not one due date. */
function rankForPriority(priority: Priority | null, groupRanks: string[]): string {
  const ranks = groupRanks.filter((rank) => rank.length > 0).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (ranks.length === 0) return generateKeyBetween(null, null);
  const lowest = ranks[0];
  const highest = ranks[ranks.length - 1];
  if (priority === 'high') return generateKeyBetween(highest, null);
  if (priority !== 'medium') return generateKeyBetween(null, lowest);
  const mid = Math.floor(ranks.length / 2);
  const lower = ranks[Math.max(0, mid - 1)];
  const upper = ranks[mid];
  if (lower === upper) return generateKeyBetween(null, upper);
  return generateKeyBetween(lower, upper);
}

const TODAY_SELECT =
  'id, day, text, task_id, routine_id, rank, checked_at, dismissed_at, focused_at, task:tasks(id, title, space:spaces(id, name, color)), routine:today_routines(days, active, section)';

type RoutineJoin = { days: number; active: boolean; section: string | null };

type TodayTaskJoin = {
  id: string;
  title: string;
  space: { id: string; name: string; color: string } | { id: string; name: string; color: string }[] | null;
};

type TodayRow = {
  id: string;
  day: string;
  text: string | null;
  task_id: string | null;
  routine_id: string | null;
  rank: string;
  checked_at: string | null;
  dismissed_at: string | null;
  focused_at: string | null;
  task: TodayTaskJoin | TodayTaskJoin[] | null;
  routine: RoutineJoin | RoutineJoin[] | null;
};

function toSection(value: string | null | undefined): PlannerSection {
  return value === 'evening' ? 'evening' : 'morning';
}

async function ensureToday(db: SupabaseClient, day: string): Promise<void> {
  const { error } = await db.rpc('ensure_today', { p_day: day });
  throwIf(error);
}

async function listToday(db: SupabaseClient, userId: string, day: string): Promise<TodayEntry[]> {
  await ensureToday(db, day);
  const rows = await readTodayRows(db, userId, day);
  return rows.filter((row) => row.dismissed_at == null).map(mapTodayRow);
}

async function listTodayPlan(db: SupabaseClient, userId: string, day: string): Promise<TodayEntry[]> {
  const rows = await readTodayRows(db, userId, day);
  const items = rows.filter((row) => row.dismissed_at == null).map(mapTodayRow);
  const routines = await db
    .from('today_routines')
    .select('id, text, task_id, days, rank, active, section, task:tasks(id, title, space:spaces(id, name, color))')
    .eq('user_id', userId)
    .eq('active', true);
  throwIf(routines.error);
  const present = new Set(rows.flatMap((row) => (row.routine_id ? [row.routine_id] : [])));
  const weekday = weekdayOfDate(day);
  const previews = ((routines.data ?? []) as RoutinePreviewRow[])
    .filter((routine) => weekday !== null && (routine.days & (1 << weekday)) !== 0 && !present.has(routine.id))
    .map((routine) => previewEntry(day, routine));
  return [...items, ...previews].sort((a, b) => rankFirst(a.rank, b.rank));
}

async function addTodayItem(
  db: SupabaseClient,
  input: { day: string; text: string | null; taskId: string | null; asOf: string | null },
): Promise<TodayEntry> {
  const { data, error } = await db.rpc('add_today_item', {
    p_day: input.day,
    p_text: input.text,
    p_task_id: input.taskId,
    p_as_of: input.asOf,
  });
  throwIf(error);
  const id = data as string;
  const { data: row, error: readError } = await db
    .from('today_items')
    .select(TODAY_SELECT)
    .eq('id', id)
    .maybeSingle();
  throwIf(readError);
  if (!row) throw new TroveError('Line not found');
  return mapTodayRow(row as TodayRow);
}

async function readTodayRows(db: SupabaseClient, userId: string, day: string): Promise<TodayRow[]> {
  const { data, error } = await db
    .from('today_items')
    .select(TODAY_SELECT)
    .eq('user_id', userId)
    .eq('day', day)
    .order('rank', { ascending: false })
    .order('created_at', { ascending: true });
  throwIf(error);
  return (data ?? []) as TodayRow[];
}

async function listOpenPast(db: SupabaseClient, userId: string, day: string): Promise<TodayEntry[]> {
  const { data, error } = await db
    .from('today_items')
    .select(TODAY_SELECT)
    .eq('user_id', userId)
    .lt('day', day)
    .is('routine_id', null)
    .is('checked_at', null)
    .is('dismissed_at', null)
    .order('day', { ascending: false })
    .order('rank', { ascending: false })
    .limit(40);
  throwIf(error);
  return ((data ?? []) as TodayRow[]).map(mapTodayRow);
}

async function checkTodayItem(
  db: SupabaseClient,
  input: { itemId: string; completeTask: boolean },
): Promise<TodayEntry> {
  const { data: existing, error: readError } = await db
    .from('today_items')
    .select(TODAY_SELECT)
    .eq('id', input.itemId)
    .maybeSingle();
  throwIf(readError);
  if (!existing) throw new TroveError('Line not found');
  const row = existing as TodayRow;
  if (row.checked_at == null) {
    if (input.completeTask && row.task_id) {
      const { error: taskError } = await db
        .from('tasks')
        .update({ status: 'done', position: Date.now() })
        .eq('id', row.task_id);
      throwIf(taskError);
    }
    const { error } = await db
      .from('today_items')
      .update({ checked_at: new Date().toISOString() })
      .eq('id', input.itemId);
    throwIf(error);
  }
  const { data: fresh, error: freshError } = await db
    .from('today_items')
    .select(TODAY_SELECT)
    .eq('id', input.itemId)
    .maybeSingle();
  throwIf(freshError);
  if (!fresh) throw new TroveError('Line not found');
  return mapTodayRow(fresh as TodayRow);
}

async function listTodaySuggestions(
  db: SupabaseClient,
  input: { day: string; asOf: string },
): Promise<TodaySuggestion[]> {
  const { data, error } = await db.rpc('list_today_suggestions', {
    p_day: input.day,
    p_as_of: input.asOf,
  });
  throwIf(error);
  return ((data ?? []) as SuggestionRow[]).map((row) => ({
    task_id: row.task_id,
    title: row.title,
    status: row.status,
    due_date: row.due_date,
    circle_id: row.space_id,
    circle_name: row.space_name,
    circle_color: row.space_color,
    rank: row.rank,
  }));
}

async function dismissTodaySuggestion(
  db: SupabaseClient,
  input: { day: string; taskId: string },
): Promise<void> {
  const { error } = await db.rpc('dismiss_today_suggestion', {
    p_day: input.day,
    p_task_id: input.taskId,
  });
  throwIf(error);
}

async function convertTodayItem(
  db: SupabaseClient,
  input: { itemId: string; circleId: string },
): Promise<{ task: TaskRecord; item: TodayEntry }> {
  const { data, error } = await db.rpc('convert_today_item_to_task', {
    p_item_id: input.itemId,
    p_space_id: input.circleId,
  });
  throwIf(error);
  const taskId = data as string;
  const task = await getTask(db, taskId);
  if (!task) throw new TroveError('Task not found');
  const { data: row, error: readError } = await db
    .from('today_items')
    .select(TODAY_SELECT)
    .eq('id', input.itemId)
    .maybeSingle();
  throwIf(readError);
  if (!row) throw new TroveError('Line not found');
  return { task, item: mapTodayRow(row as TodayRow) };
}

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

async function dismissTodayItem(db: SupabaseClient, itemId: string): Promise<void> {
  const { error } = await db.rpc('dismiss_today_item', { p_item_id: itemId });
  throwIf(error);
}

async function restoreTodayItem(db: SupabaseClient, itemId: string): Promise<TodayEntry> {
  const { error } = await db.rpc('restore_today_item', { p_item_id: itemId });
  throwIf(error);
  const { data: row, error: readError } = await db.from('today_items').select(TODAY_SELECT).eq('id', itemId).maybeSingle();
  throwIf(readError);
  if (!row) throw new TroveError('Line not found');
  return mapTodayRow(row as TodayRow);
}

async function moveTodayItem(
  db: SupabaseClient,
  input: { itemId: string; day: string; asOf: string },
): Promise<TodayEntry> {
  const { error } = await db.rpc('move_today_item_to_day', {
    p_item_id: input.itemId,
    p_day: input.day,
    p_as_of: input.asOf,
  });
  throwIf(error);
  const { data: row, error: readError } = await db
    .from('today_items')
    .select(TODAY_SELECT)
    .eq('id', input.itemId)
    .maybeSingle();
  throwIf(readError);
  if (!row) throw new TroveError('Line not found');
  return mapTodayRow(row as TodayRow);
}

type RoutinePreviewRow = {
  id: string;
  text: string | null;
  task_id: string | null;
  days: number;
  rank: string;
  section: string | null;
  task: TodayTaskJoin | TodayTaskJoin[] | null;
};

function previewEntry(day: string, routine: RoutinePreviewRow): TodayEntry {
  const task = one(routine.task);
  const space = one(task?.space ?? null);
  return {
    id: `preview:${routine.id}`,
    day,
    text: routine.text,
    task_id: routine.task_id,
    task_title: task?.title ?? null,
    circle_id: space?.id ?? null,
    circle_name: space?.name ?? null,
    circle_color: space?.color ?? null,
    routine_id: routine.id,
    repeat_days: routine.days,
    rank: routine.rank,
    checked_at: null,
    section: toSection(routine.section),
    focused: false,
  };
}

function rankFirst(a: string, b: string): number {
  if (a === b) return 0;
  return a > b ? -1 : 1;
}

function mapTodayRow(row: TodayRow): TodayEntry {
  const task = one(row.task);
  const space = one(task?.space ?? null);
  const routine = one(row.routine);
  return {
    id: row.id,
    day: row.day,
    text: row.text,
    task_id: row.task_id,
    task_title: task?.title ?? null,
    circle_id: space?.id ?? null,
    circle_name: space?.name ?? null,
    circle_color: space?.color ?? null,
    routine_id: row.routine_id,
    repeat_days: routine?.active ? routine.days : null,
    rank: row.rank,
    checked_at: row.checked_at,
    section: row.routine_id ? toSection(routine?.section) : null,
    focused: Boolean(row.focused_at),
  };
}

async function dayPicked(db: SupabaseClient, userId: string, day: string): Promise<boolean> {
  const { data, error } = await db
    .from('today_day_state')
    .select('picked_at')
    .eq('user_id', userId)
    .eq('day', day)
    .maybeSingle();
  throwIf(error);
  return Boolean((data as { picked_at: string | null } | null)?.picked_at);
}

/**
 * Replace the day's picks. A line that was not already picked rises to the top
 * of the day's open lines, in the order given, as it does in the app. Lines
 * that stay picked keep their rank.
 */
async function setTodayPicks(
  db: SupabaseClient,
  userId: string,
  input: { day: string; itemIds: string[] },
): Promise<void> {
  const { data, error } = await db
    .from('today_items')
    .select('id, rank, checked_at, focused_at')
    .eq('user_id', userId)
    .eq('day', input.day)
    .is('routine_id', null)
    .is('dismissed_at', null);
  throwIf(error);
  const rows = (data ?? []) as { id: string; rank: string; checked_at: string | null; focused_at: string | null }[];
  const alreadyPicked = new Set(rows.filter((row) => row.focused_at).map((row) => row.id));
  const rising = input.itemIds.filter((id) => !alreadyPicked.has(id));
  let top: string | null = null;
  for (const row of rows) {
    if (row.checked_at !== null || rising.includes(row.id)) continue;
    if (top === null || row.rank > top) top = row.rank;
  }
  // Ascending keys above the current top; the first new pick gets the highest.
  const keys = rising.length > 0 ? generateNKeysBetween(top, null, rising.length).reverse() : [];
  const rankOf = new Map(rising.map((id, index) => [id, keys[index]]));
  const { error: pickError } = await db.rpc('set_focus_picks', {
    p_day: input.day,
    p_item_ids: input.itemIds,
    p_ranks: input.itemIds.map((id) => rankOf.get(id) ?? ''),
  });
  throwIf(pickError);
}

const ROUTINE_SELECT = 'id, text, task_id, days, rank, section, task:tasks(title)';

type RoutineRow = {
  id: string;
  text: string | null;
  task_id: string | null;
  days: number;
  rank: string;
  section: string | null;
  task: { title: string } | { title: string }[] | null;
};

function mapRoutine(row: RoutineRow): RoutineEntry {
  return {
    id: row.id,
    text: row.text,
    task_id: row.task_id,
    task_title: one(row.task)?.title ?? null,
    section: toSection(row.section),
    days: row.days,
    weekdays: maskToWeekdays(row.days),
    rank: row.rank,
  };
}

async function createRoutine(
  db: SupabaseClient,
  input: { text: string; section: PlannerSection; days: number; day: string; asOf: string },
): Promise<RoutineEntry> {
  const { data, error } = await db.rpc('add_today_routine', {
    p_text: input.text,
    p_section: input.section,
    p_days: input.days,
    p_day: input.day,
    p_as_of: input.asOf,
  });
  throwIf(error);
  const { data: row, error: readError } = await db
    .from('today_routines')
    .select(ROUTINE_SELECT)
    .eq('id', data as string)
    .maybeSingle();
  throwIf(readError);
  if (!row) throw new TroveError('Routine not found');
  return mapRoutine(row as RoutineRow);
}

async function listRoutines(db: SupabaseClient, userId: string): Promise<RoutineEntry[]> {
  const { data, error } = await db
    .from('today_routines')
    .select(ROUTINE_SELECT)
    .eq('user_id', userId)
    .eq('active', true)
    .order('rank', { ascending: false });
  throwIf(error);
  const routines = ((data ?? []) as RoutineRow[]).map(mapRoutine);
  return [...routines.filter((r) => r.section === 'morning'), ...routines.filter((r) => r.section === 'evening')];
}

type FocusStateRow = {
  task_id: string;
  today_count: number;
  total_count: number;
  running_id: string | null;
  running_started_at: string | null;
  running_ends_at: string | null;
  last_completed_at: string | null;
};

async function listFocusSessions(
  db: SupabaseClient,
  userId: string,
  input: { day: string; taskIds: string[] | null },
): Promise<FocusSessionEntry[]> {
  let taskIds = input.taskIds;
  if (!taskIds) {
    const { data, error } = await db
      .from('today_items')
      .select('task_id')
      .eq('user_id', userId)
      .eq('day', input.day)
      .is('dismissed_at', null)
      .not('task_id', 'is', null);
    throwIf(error);
    taskIds = [...new Set(((data ?? []) as { task_id: string }[]).map((row) => row.task_id))];
  }
  const { data, error } = await db.rpc('list_focus_state', { p_day: input.day, p_task_ids: taskIds });
  throwIf(error);
  return ((data ?? []) as FocusStateRow[]).map((row) => ({
    task_id: row.task_id,
    today_count: Number(row.today_count),
    total_count: Number(row.total_count),
    last_completed_at: row.last_completed_at,
    running:
      row.running_id && row.running_started_at && row.running_ends_at
        ? { id: row.running_id, started_at: row.running_started_at, ends_at: row.running_ends_at }
        : null,
  }));
}

function isRepeatUnit(value: string | null | undefined): value is RepeatUnit {
  return value === 'day' || value === 'week' || value === 'month';
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function throwIf(error: { message: string; code?: string } | null): asserts error is null {
  if (!error) return;
  if (/row-level security|permission denied/i.test(error.message)) {
    throw new TroveError('You do not have permission to do that.');
  }
  throw new TroveError(error.message);
}
