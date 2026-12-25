import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  checkSubstep,
  listSubsteps,
  MCP_TOOL_NAMES,
  TASK_MEDIA_MAX_BYTES,
  OPEN_PAST_LIMIT,
  TroveError,
  type AttachmentRecord,
  type Circle,
  type CreateTaskInput,
  type InviteResult,
  type Member,
  type MoveResult,
  type Role,
  type TaskPatch,
  type SubstepRecord,
  type TaskRecord,
  type TaskWrite,
  type TroveStore,
  type FocusSessionEntry,
  type GoalRecord,
  type NoteRecord,
  addRoutine,
  listFocusSessions,
  listRoutines,
  maskToWeekdays,
  plannerOrder,
  setTodayPicks,
  weekdaysToMask,
  createGoal,
  listGoals,
  updateGoal,
  createNote,
  deleteNote,
  getNote,
  listNotes,
  pinNote,
  updateNote,
  addAgentLogEntry,
  addTaskAttachment,
  assignTask,
  bytesMatchContentType,
  checkAttachmentSize,
  completeTask,
  createCircle,
  createProject,
  createTask,
  createTasksBulk,
  getCircle,
  getTask,
  handoffTask,
  inviteToCircle,
  listAgentLog,
  addTodayItem,
  checkTodayItem,
  convertTodayItemToTask,
  dismissTodayItem,
  dismissTodaySuggestion,
  listOpenPastToday,
  listTodaySuggestions,
  listCircles,
  listCircleTasks,
  listMyTasks,
  listProjects,
  listToday,
  moveTask,
  moveTodayItem,
  restoreTodayItem,
  TASK_STATUSES,
  toolDescriptions,
  planMove,
  resolveRepeat,
  setMemberProjects,
  updateProject,
  updateTask,
  weekdayOfDate,
} from './mcpTools';
import { inviteUrl } from './links';
import { compareRank, rankAtBottom, rankAtTop } from './rank';
import {
  dayMatches,
  isSuggestionDay,
  planTodayMaterialisation,
  resolveTodaySuggestions,
  shiftDay,
  type MineAction,
} from './today';

const ME = 'user-me';
const SAM = 'user-sam';
const PERSONAL = 'circle-personal';
const HOUSE = 'circle-house';

test('the tool catalog matches the handlers we ship', () => {
  assert.deepEqual(MCP_TOOL_NAMES, [
    'list_circles',
    'get_circle',
    'create_circle',
    'list_my_tasks',
    'list_circle_tasks',
    'create_task',
    'create_tasks_bulk',
    'update_task',
    'complete_task',
    'assign_task',
    'handoff_task',
    'add_agent_log_entry',
    'list_agent_log',
    'get_task',
    'list_substeps',
    'check_substep',
    'move_task',
    'add_task_attachment',
    'list_members',
    'invite_to_circle',
    'list_projects',
    'create_project',
    'update_project',
    'set_member_projects',
    'list_today',
    'add_today_item',
    'dismiss_today_item',
    'restore_today_item',
    'move_today_item_to_day',
    'list_open_past_today',
    'check_today_item',
    'list_today_suggestions',
    'dismiss_today_suggestion',
    'convert_today_item_to_task',
    'set_today_picks',
    'add_routine',
    'list_routines',
    'list_focus_sessions',
    'add_inbox_item',
    'list_goals',
    'create_goal',
    'update_goal',
    'list_notes',
    'get_note',
    'create_note',
    'update_note',
    'pin_note',
    'delete_note',
  ]);
  assert.deepEqual(TASK_STATUSES, ['todo', 'in_progress', 'done']);
  assert.equal(/use handoff_task/.test(toolDescriptions.assign_task), true);
  assert.equal(/use handoff_task/.test(toolDescriptions.update_task), true);
  assert.equal(/assign yourself and set in_progress/.test(toolDescriptions.create_task), true);
  for (const name of ['create_task', 'update_task', 'list_my_tasks', 'list_circle_tasks'] as const) {
    assert.equal(toolDescriptions[name].includes('in_progress'), true, name);
  }
});

test('projects group actions and a limited member only sees those projects', async () => {
  const store = memoryStore({ houseRole: 'admin' });
  const created = await createProject(store, { name: 'Greenhouse', circle_id: HOUSE, color: 'moss' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const projectId = created.data.project.id;
  const task = await createTask(store, { title: 'Water seedlings', circle_id: HOUSE, project_id: projectId });
  assert.equal(task.ok, true);
  if (!task.ok) return;
  assert.equal(task.data.task.project_id, projectId);

  const listed = await listCircleTasks(store, { circle_id: HOUSE, project_id: projectId });
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.deepEqual(listed.data.tasks.map((item) => item.id), [task.data.task.id]);

  const cleared = await updateTask(store, { task_id: task.data.task.id, project_id: null });
  assert.equal(cleared.ok, true);
  if (!cleared.ok) return;
  assert.equal(cleared.data.task.project_id, null);

  await setMemberProjects(store, { circle_id: HOUSE, user: 'Sam', project_ids: [projectId] });
  const projects = await listProjects(store, { circle_id: HOUSE });
  assert.equal(projects.ok, true);
  if (!projects.ok) return;
  assert.equal(projects.data.projects[0]?.member_ids.includes(SAM), true);

  const archived = await updateProject(store, { project_id: projectId, archived: true, name: 'Glasshouse' });
  assert.equal(archived.ok, true);
  if (!archived.ok) return;
  assert.equal(archived.data.project.name, 'Glasshouse');
  assert.equal(archived.data.project.archived_at !== null, true);
  const hidden = await listProjects(store, { circle_id: HOUSE });
  assert.equal(hidden.ok, true);
  if (!hidden.ok) return;
  assert.equal(hidden.data.projects.length, 0);
});

test('handoff_task replaces the caller, keeps rank, and records the note', async () => {
  const store = memoryStore();
  store.addMember(HOUSE, { user_id: 'user-priya', display_name: 'Priya', role: 'member', is_agent: false });
  const created = await createTask(store, {
    title: 'Fix the gate',
    circle_id: HOUSE,
    assignees: ['me', 'Sam'],
    status: 'todo',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const handed = await handoffTask(store, {
    task_id: created.data.task.id,
    to: 'Priya',
    status: 'in_progress',
    note: '  Half done  ',
  });
  assert.equal(handed.ok, true);
  if (!handed.ok) return;
  assert.deepEqual(
    handed.data.task.assignees.map((person) => person.display_name),
    ['Priya', 'Sam'],
  );
  assert.equal(handed.data.task.status, 'in_progress');
  assert.equal(handed.data.task.rank, created.data.task.rank);
  assert.equal(handed.data.task.latest_handoff?.note, 'Half done');
  assert.equal(handed.data.task.latest_handoff?.from_name, 'Luke');
  assert.equal(handed.data.task.latest_handoff?.to_name, 'Priya');
  assert.equal(handed.data.task.agent_log_count, 0);

  const again = await handoffTask(store, { task_id: created.data.task.id, to: 'Sam' });
  assert.equal(again.ok, false);
  if (again.ok) return;
  assert.equal(/isn't yours to hand off/.test(again.error), true);

  const mine = await createTask(store, { title: 'Mine only', circle_id: HOUSE });
  assert.equal(mine.ok, true);
  if (!mine.ok) return;
  const self = await handoffTask(store, { task_id: mine.data.task.id, to: 'me' });
  assert.equal(self.ok, false);
  if (self.ok) return;
  assert.equal(self.error, 'You already have this task');
  const done = await handoffTask(store, { task_id: mine.data.task.id, to: 'Sam', status: 'done' });
  assert.equal(done.ok, false);
  if (done.ok) return;
  assert.equal(/complete it instead/.test(done.error), true);
});

test('agent log tools reject humans and return the newest entries', async () => {
  const store = memoryStore();
  const created = await createTask(store, { title: 'Draft the reply', circle_id: HOUSE, status: 'in_progress' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const blocked = await addAgentLogEntry(store, { task_id: created.data.task.id, body: 'Hello' });
  assert.equal(blocked.ok, false);
  if (blocked.ok) return;
  assert.equal(blocked.error, 'Only agents write to the agent log');

  store.markAgent(HOUSE, ME);
  const first = await addAgentLogEntry(store, { task_id: created.data.task.id, body: '  Drafted the reply email  ' });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.data.entry.body, 'Drafted the reply email');
  const second = await addAgentLogEntry(store, { task_id: created.data.task.id, body: 'Sent it' });
  assert.equal(second.ok, true);

  const listed = await listAgentLog(store, { task_id: created.data.task.id, limit: 20 });
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.deepEqual(
    listed.data.entries.map((entry) => entry.body),
    ['Sent it', 'Drafted the reply email'],
  );

  const detail = await getTask(store, { task_id: created.data.task.id });
  assert.equal(detail.ok, true);
  if (!detail.ok) return;
  assert.equal(detail.data.task.agent_log_count, 2);
  assert.equal(detail.data.task.agent_log.length, 2);
  assert.equal(detail.data.task.latest_handoff, null);

  const blank = await addAgentLogEntry(store, { task_id: created.data.task.id, body: '   ' });
  assert.equal(blank.ok, false);
  if (blank.ok) return;
  assert.equal(/needs text/.test(blank.error), true);
});

test('planMove keeps a member assignee and clears anyone outside the destination', () => {
  const kept = planMove({
    callerSourceRole: 'owner',
    callerIsTargetMember: true,
    targetExists: true,
    sourceCircleId: PERSONAL,
    targetCircleId: HOUSE,
    assigneeIds: [ME],
    targetMemberIds: [ME, SAM],
    tags: [{ name: 'shop', circle_id: PERSONAL }],
  });
  assert.equal(kept.ok, true);
  if (!kept.ok) return;
  assert.equal(kept.assigneeCleared, false);
  assert.deepEqual(kept.nextAssigneeIds, [ME]);
  assert.equal(kept.tagsRemoved, 1);

  const cleared = planMove({
    callerSourceRole: 'member',
    callerIsTargetMember: true,
    targetExists: true,
    sourceCircleId: HOUSE,
    targetCircleId: PERSONAL,
    assigneeIds: [SAM],
    targetMemberIds: [ME],
    tags: [],
  });
  assert.equal(cleared.ok, true);
  if (!cleared.ok) return;
  assert.equal(cleared.assigneeCleared, true);
  assert.deepEqual(cleared.nextAssigneeIds, []);

  const partial = planMove({
    callerSourceRole: 'member',
    callerIsTargetMember: true,
    targetExists: true,
    sourceCircleId: HOUSE,
    targetCircleId: PERSONAL,
    assigneeIds: [SAM, ME],
    targetMemberIds: [ME],
    tags: [],
  });
  assert.equal(partial.ok, true);
  if (!partial.ok) return;
  assert.equal(partial.assigneeCleared, true);
  assert.deepEqual(partial.nextAssigneeIds, [ME]);

  const viewer = planMove({
    callerSourceRole: 'viewer',
    callerIsTargetMember: true,
    targetExists: true,
    sourceCircleId: HOUSE,
    targetCircleId: PERSONAL,
    assigneeIds: [],
    targetMemberIds: [ME],
    tags: [],
  });
  assert.deepEqual(viewer, { ok: false, error: 'You cannot edit tasks in this circle' });

  const stranger = planMove({
    callerSourceRole: 'member',
    callerIsTargetMember: false,
    targetExists: true,
    sourceCircleId: HOUSE,
    targetCircleId: 'circle-other',
    assigneeIds: [],
    targetMemberIds: [],
    tags: [],
  });
  assert.deepEqual(stranger, { ok: false, error: 'Circle not found' });
});

test('create_task defaults to the personal circle and assigns the caller', async () => {
  const store = memoryStore();
  const created = await createTask(store, { title: '  Call the plumber  ', notes: 'Leak under the sink' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.data.existing, false);
  assert.equal(created.data.task.title, 'Call the plumber');
  assert.equal(created.data.task.circle_id, PERSONAL);
  assert.equal(created.data.task.assignee_id, ME);
  assert.deepEqual(
    created.data.task.assignees.map((person) => person.user_id),
    [ME],
  );
  assert.equal(created.data.task.notes, 'Leak under the sink');
  assert.equal(created.data.task.status, 'todo');
});

test('a viewer cannot create or move, and Mine is not a circle', async () => {
  const store = memoryStore({ houseRole: 'viewer' });
  const created = await createTask(store, { title: 'Nope', circle_name: 'House' });
  assert.deepEqual(created, { ok: false, error: 'You cannot edit tasks in this circle' });

  const mine = await createTask(store, { title: 'Nope', circle_name: 'Mine' });
  assert.equal(mine.ok, false);
  if (mine.ok) return;
  assert.equal(mine.error.includes('not a circle'), true);

  const task = await createTask(store, { title: 'Stay put' });
  assert.equal(task.ok, true);
  if (!task.ok) return;
  store.setRole(PERSONAL, 'viewer');
  const moved = await moveTask(store, { task_id: task.data.task.id, circle_name: 'House' });
  assert.deepEqual(moved, { ok: false, error: 'You cannot edit tasks in this circle' });
});

test('move_task keeps the caller when they belong to the destination and drops old tags', async () => {
  const store = memoryStore();
  const created = await createTask(store, {
    title: 'Buy paint',
    tags: ['shop'],
    personal: true,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const moved = await moveTask(store, { task_id: created.data.task.id, circle_name: 'house' });
  assert.equal(moved.ok, true);
  if (!moved.ok) return;
  assert.equal(moved.data.already_there, false);
  assert.equal(moved.data.assignee_cleared, false);
  assert.equal(moved.data.task.circle_id, HOUSE);
  assert.equal(moved.data.task.assignee_id, ME);
  assert.equal(moved.data.tags_removed, 1);
  assert.deepEqual(moved.data.task.tags, []);
});

test('move_task clears an assignee who is not in the destination circle', async () => {
  const store = memoryStore();
  const created = await createTask(store, {
    title: 'Mow the lawn',
    circle_name: 'House',
    assignee: 'Sam',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.data.task.assignee_id, SAM);

  const moved = await moveTask(store, { task_id: created.data.task.id, personal: true });
  assert.equal(moved.ok, true);
  if (!moved.ok) return;
  assert.equal(moved.data.assignee_cleared, true);
  assert.equal(moved.data.task.assignee_id, null);
  assert.equal(moved.data.task.circle_id, PERSONAL);
});

test('create and list tasks include the repeat rule and series id', async () => {
  const store = memoryStore();
  const created = await createTask(store, {
    title: 'Bins',
    circle_name: 'House',
    due_date: '2026-10-07',
    repeat_unit: 'week',
    repeat_interval: 1,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.data.task.repeat_unit, 'week');
  assert.equal(created.data.task.repeat_interval, 1);
  assert.equal(created.data.task.repeat_weekday, 3);
  assert.equal(created.data.task.recurrence_series_id, created.data.task.id);
  assert.equal(Object.hasOwn(created.data.task, 'recurrence_source_id'), false);

  const daily = await createTask(store, {
    title: 'Water',
    personal: true,
    repeat_unit: 'day',
    repeat_interval: 2,
  });
  assert.equal(daily.ok, true);
  if (!daily.ok) return;
  assert.equal(daily.data.task.repeat_unit, 'day');
  assert.equal(daily.data.task.repeat_interval, 2);
  assert.equal(daily.data.task.repeat_weekday, null);
  assert.equal(daily.data.task.recurrence_series_id, daily.data.task.id);

  const listed = await listCircleTasks(store, { circle_name: 'House' });
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.equal(listed.data.tasks[0]?.repeat_unit, 'week');
  assert.equal(listed.data.tasks[0]?.recurrence_series_id, created.data.task.id);

  const mine = await listMyTasks(store, {});
  assert.equal(mine.ok, true);
  if (!mine.ok) return;
  const water = mine.data.tasks.find((task) => task.title === 'Water');
  assert.equal(water?.title, 'Water');
  if (!water) return;
  assert.equal(water.repeat_interval, 2);
  assert.equal(Object.hasOwn(water, 'recurrence_source_id'), false);

  const once = await createTask(store, { title: 'Once', repeat_unit: 'never' });
  assert.equal(once.ok, true);
  if (!once.ok) return;
  assert.equal(once.data.task.repeat_unit, null);
  assert.equal(once.data.task.recurrence_series_id, null);
});

test('repeat rules reject bad values and never clears without dropping the series', async () => {
  const store = memoryStore();
  const missingUnit = await createTask(store, { title: 'Nope', repeat_interval: 3 });
  assert.deepEqual(missingUnit, { ok: false, error: 'Set repeat_unit to day, week, or month before repeat_interval.' });

  const badInterval = await createTask(store, { title: 'Nope', repeat_unit: 'month', repeat_interval: 100 });
  assert.deepEqual(badInterval, { ok: false, error: 'repeat_interval must be an integer from 1 to 99.' });

  const badWeekday = await createTask(store, { title: 'Nope', repeat_unit: 'week', repeat_weekday: 7 });
  assert.deepEqual(badWeekday, {
    ok: false,
    error: 'repeat_weekday must be an integer from 0 (Sunday) to 6 (Saturday), or null.',
  });

  const weekdayOnDay = await createTask(store, { title: 'Nope', repeat_unit: 'day', repeat_weekday: 1 });
  assert.deepEqual(weekdayOnDay, { ok: false, error: 'repeat_weekday is only used when repeat_unit is week.' });

  const created = await createTask(store, {
    title: 'Bins',
    due_date: '2026-10-07',
    repeat_unit: 'week',
    repeat_weekday: 3,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const cleared = await updateTask(store, { task_id: created.data.task.id, repeat_unit: 'never' });
  assert.equal(cleared.ok, true);
  if (!cleared.ok) return;
  assert.equal(cleared.data.task.repeat_unit, null);
  assert.equal(cleared.data.task.repeat_interval, 1);
  assert.equal(cleared.data.task.repeat_weekday, null);
  assert.equal(cleared.data.task.recurrence_series_id, created.data.task.id);

  const nulled = await updateTask(store, { task_id: created.data.task.id, repeat_unit: null });
  assert.equal(nulled.ok, true);
  if (!nulled.ok) return;
  assert.equal(nulled.data.task.repeat_unit, null);

  const conflict = await updateTask(store, {
    task_id: created.data.task.id,
    repeat_unit: 'never',
    repeat_interval: 2,
  });
  assert.deepEqual(conflict, {
    ok: false,
    error: 'repeat_unit null or never clears the rule. Omit repeat_interval and repeat_weekday.',
  });

  const again = await updateTask(store, {
    task_id: created.data.task.id,
    repeat_unit: 'week',
    repeat_interval: 2,
  });
  assert.equal(again.ok, true);
  if (!again.ok) return;
  assert.equal(again.data.task.repeat_unit, 'week');
  assert.equal(again.data.task.repeat_interval, 2);
  assert.equal(again.data.task.repeat_weekday, 3);
  assert.equal(again.data.task.recurrence_series_id, created.data.task.id);
});

test('a week with no due date uses the UTC weekday, and bulk create stores the rule', async () => {
  assert.equal(weekdayOfDate('2026-10-03'), 6);
  const resolved = resolveRepeat({
    input: { repeat_unit: 'week' },
    current: { repeat_unit: null, repeat_interval: 1, repeat_weekday: null },
    dueDate: null,
    todayUtc: '2026-10-03',
    mode: 'create',
  });
  assert.deepEqual(resolved, { repeat_unit: 'week', repeat_interval: 1, repeat_weekday: 6 });

  const store = memoryStore();
  const bulk = await createTasksBulk(store, {
    personal: true,
    tasks: [{ title: 'Stretch', repeat_unit: 'month' }],
  });
  assert.equal(bulk.ok, true);
  if (!bulk.ok) return;
  assert.equal(bulk.data.created[0]?.repeat_unit, 'month');
  assert.equal(bulk.data.created[0]?.repeat_interval, 1);
  assert.equal(bulk.data.created[0]?.repeat_weekday, null);
  assert.equal(bulk.data.created[0]?.recurrence_series_id, bulk.data.created[0]?.id);
});

test('a viewer of the destination can still receive a task', async () => {
  const store = memoryStore({ houseRole: 'viewer' });
  const created = await createTask(store, { title: 'Shared later', assignee: 'me' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const moved = await moveTask(store, { task_id: created.data.task.id, circle_id: HOUSE });
  assert.equal(moved.ok, true);
  if (!moved.ok) return;
  assert.equal(moved.data.task.circle_id, HOUSE);
  assert.equal(moved.data.assignee_cleared, false);
});

test('bulk import is idempotent on external_id and refuses more than 100 tasks', async () => {
  const store = memoryStore();
  const first = await createTasksBulk(store, {
    circle_name: 'House',
    tasks: [
      { title: 'Bins', external_id: 'notion-1' },
      { title: 'Bins again', external_id: 'notion-1' },
      { title: '' },
    ],
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.data.created.length, 1);
  assert.equal(first.data.existing.length, 1);
  assert.equal(first.data.existing[0]?.id, first.data.created[0]?.id);
  assert.equal(first.data.failed.length, 1);
  assert.equal(store.tasks.length, 1);

  const retry = await createTask(store, { title: 'Ignored', external_id: 'notion-1', personal: true });
  assert.equal(retry.ok, true);
  if (!retry.ok) return;
  assert.equal(retry.data.existing, true);
  assert.equal(retry.data.task.circle_id, HOUSE);
  assert.equal(store.tasks.length, 1);

  const tooMany: CreateTaskInput[] = Array.from({ length: 101 }, (_, index) => ({
    title: `Task ${index}`,
  }));
  const rejected = await createTasksBulk(store, { tasks: tooMany });
  assert.equal(rejected.ok, false);
  assert.equal(store.tasks.length, 1);
});

test('list_my_tasks filters by circle, status, and due date', async () => {
  const store = memoryStore();
  await createTask(store, { title: 'Today', due_date: '2026-10-01', personal: true });
  await createTask(store, {
    title: 'Later',
    due_date: '2026-10-20',
    circle_name: 'House',
    status: 'todo',
  });
  await createTask(store, { title: 'Done already', status: 'done', personal: true });

  const mine = await listMyTasks(store, { due_before: '2026-10-10' });
  assert.equal(mine.ok, true);
  if (!mine.ok) return;
  assert.deepEqual(
    mine.data.tasks.map((task) => task.title),
    ['Today'],
  );

  const house = await listMyTasks(store, { circle_name: 'House', status: 'todo' });
  assert.equal(house.ok, true);
  if (!house.ok) return;
  assert.deepEqual(
    house.data.tasks.map((task) => task.title),
    ['Later'],
  );
});

test('assign_task resolves a display name and complete_task marks done', async () => {
  const store = memoryStore();
  const created = await createTask(store, { title: 'Choir music', circle_name: 'House', assignee: null });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.data.task.assignee_id, null);

  const assigned = await assignTask(store, { task_id: created.data.task.id, assignee: 'sam' });
  assert.equal(assigned.ok, true);
  if (!assigned.ok) return;
  assert.equal(assigned.data.task.assignee_id, SAM);
  assert.deepEqual(
    assigned.data.task.assignees.map((person) => person.user_id),
    [SAM],
  );

  const both = await assignTask(store, {
    task_id: created.data.task.id,
    assignees: ['me', 'Sam'],
  });
  assert.equal(both.ok, true);
  if (!both.ok) return;
  assert.deepEqual(
    both.data.task.assignees.map((person) => person.user_id),
    [ME, SAM],
  );
  assert.equal(both.data.task.assignee_id, ME);

  const clash = await assignTask(store, {
    task_id: created.data.task.id,
    assignee: 'me',
    assignees: ['Sam'],
  });
  assert.deepEqual(clash, { ok: false, error: 'Pass assignee or assignees, not both.' });

  const doing = await updateTask(store, { task_id: created.data.task.id, status: 'in_progress' });
  assert.equal(doing.ok, true);
  if (!doing.ok) return;
  assert.equal(doing.data.task.status, 'in_progress');

  const inProgress = await listMyTasks(store, { status: 'in_progress' });
  assert.equal(inProgress.ok, true);
  if (!inProgress.ok) return;
  assert.deepEqual(
    inProgress.data.tasks.map((task) => task.title),
    ['Choir music'],
  );
  const stillTodo = await listMyTasks(store, { status: 'todo' });
  assert.equal(stillTodo.ok, true);
  if (!stillTodo.ok) return;
  assert.equal(
    stillTodo.data.tasks.some((task) => task.id === created.data.task.id),
    false,
  );

  const unknown = await updateTask(store, { task_id: created.data.task.id, status: 'doing' });
  assert.deepEqual(unknown, { ok: false, error: 'Unknown status.' });
  assert.equal(store.tasks.find((task) => task.id === created.data.task.id)?.status, 'in_progress');

  const missing = await assignTask(store, { task_id: created.data.task.id, assignee: 'Priya' });
  assert.equal(missing.ok, false);

  const done = await completeTask(store, { task_id: created.data.task.id });
  assert.equal(done.ok, true);
  if (!done.ok) return;
  assert.equal(done.data.task.status, 'done');
});

test('list_my_tasks includes a task where the caller is a later assignee', async () => {
  const store = memoryStore();
  const created = await createTask(store, {
    title: 'Shared greenhouse',
    circle_name: 'House',
    assignees: ['Sam', 'me'],
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.data.task.assignee_id, SAM);

  const mine = await listMyTasks(store, {});
  assert.equal(mine.ok, true);
  if (!mine.ok) return;
  assert.deepEqual(
    mine.data.tasks.map((task) => task.title),
    ['Shared greenhouse'],
  );
});

test('invite_to_circle rejects viewers and the owner role', async () => {
  const store = memoryStore({ houseRole: 'member' });
  const denied = await inviteToCircle(store, {
    circle_name: 'House',
    email: 'friend@example.com',
  });
  assert.equal(denied.ok, false);

  store.setRole(HOUSE, 'admin');
  const owner = await inviteToCircle(store, {
    circle_name: 'House',
    email: 'friend@example.com',
    role: 'owner',
  });
  assert.equal(owner.ok, false);

  const invited = await inviteToCircle(store, {
    circle_name: 'House',
    email: ' Friend@Example.com ',
  });
  assert.equal(invited.ok, true);
  if (!invited.ok) return;
  assert.equal(invited.data.invite.email, 'friend@example.com');
  assert.equal(invited.data.invite.role, 'member');
  assert.equal(invited.data.invite.is_agent, false);
  assert.equal(invited.data.invite.url.startsWith('https://'), true);
  assert.equal(invited.data.invite.url.includes('/open?to=invite%2F'), true);

  const agent = await inviteToCircle(store, {
    circle_name: 'House',
    email: 'helper@example.com',
    agent: true,
  });
  assert.equal(agent.ok, true);
  if (!agent.ok) return;
  assert.equal(agent.data.invite.is_agent, true);
  assert.equal(agent.data.invite.role, 'member');
});

test('invite_to_circle stops at the daily email cap before creating an invite', async () => {
  const store = memoryStore({ recentInvites: 25 });
  let created = 0;
  const original = store.createInvite.bind(store);
  store.createInvite = async (input) => {
    created += 1;
    return original(input);
  };
  const limited = await inviteToCircle(store, {
    circle_name: 'House',
    email: 'one-more@example.com',
  });
  assert.equal(limited.ok, false);
  if (limited.ok) return;
  assert.equal(/25 invites/.test(limited.error), true);
  assert.equal(/no email was sent/.test(limited.error), true);
  assert.equal(created, 0);
});

test('open-task counts are loaded only for circle reads', async () => {
  const store = memoryStore();
  await createTask(store, { title: 'No count' });
  assert.equal(store.calls.counts, 0);
  assert.equal(store.calls.plain > 0, true);

  store.calls.plain = 0;
  const listed = await listCircles(store);
  assert.equal(listed.ok, true);
  const fetched = await getCircle(store, { circle_name: 'House' });
  assert.equal(fetched.ok, true);
  assert.equal(store.calls.counts, 2);
  assert.equal(store.calls.plain, 0);
});

test('create_circle makes the caller the owner and keeps the personal circle', async () => {
  const store = memoryStore();
  const created = await createCircle(store, { name: '  Garden  ', color: 'Terracotta' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.data.circle.name, 'Garden');
  assert.equal(created.data.circle.color, 'terracotta');
  assert.equal(created.data.circle.role, 'owner');
  assert.equal(created.data.circle.is_personal, false);
  assert.equal(created.data.circle.open_task_count, 0);
  assert.equal(/^circle-/.test(created.data.circle.id), true);

  const listed = await listCircles(store);
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.equal(listed.data.circles.some((circle) => circle.id === created.data.circle.id), true);
  assert.equal(store.membersOf(created.data.circle.id).some((member) => member.user_id === ME && member.role === 'owner'), true);

  const personal = await createCircle(store, { name: 'Notes', color: '#C16E43' });
  assert.equal(personal.ok, true);
  if (!personal.ok) return;
  assert.equal(personal.data.circle.color, '#c16e43');
  assert.equal(personal.data.circle.is_personal, false);

  const unnamed = await createCircle(store, { name: '   ' });
  assert.deepEqual(unnamed, { ok: false, error: 'Give your circle a name, like Home or Garden.' });

  const emoji = await createCircle(store, { name: 'Garden', color: '🌿' });
  assert.equal(emoji.ok, false);
});

test('add_task_attachment stores images in app order and rejects viewers', async () => {
  const store = memoryStore();
  const created = await createTask(store, { title: 'Call the plumber', personal: true });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const taskId = created.data.task.id;

  const first = await addTaskAttachment(store, {
    task_id: taskId,
    content_type: 'image/jpeg',
    filename: 'leak.JPEG',
    data_base64: toBase64(jpegBytes()),
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(new RegExp(`^${PERSONAL}/${taskId}/[0-9a-f-]{36}\\.jpeg$`).test(first.data.attachment.path), true);
  assert.equal(first.data.attachment.media_type, 'image');
  assert.equal(first.data.attachment.id.length > 0, true);

  const second = await addTaskAttachment(store, {
    task_id: taskId,
    content_type: 'video/mp4',
    filename: 'clip.mp4',
    data_base64: toBase64(mp4Bytes()),
  });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(/\.mp4$/.test(second.data.attachment.path), true);
  assert.equal(second.data.attachment.media_type, 'video');
  assert.deepEqual(
    store.attachments.map((item) => item.id),
    [first.data.attachment.id, second.data.attachment.id],
  );
  assert.equal(store.attachments[0]?.created_at < store.attachments[1]?.created_at, true);

  const mismatch = await addTaskAttachment(store, {
    task_id: taskId,
    content_type: 'image/png',
    data_base64: toBase64(jpegBytes()),
  });
  assert.deepEqual(mismatch, { ok: false, error: 'File contents do not match content_type.' });

  store.setRole(PERSONAL, 'viewer');
  const denied = await addTaskAttachment(store, {
    task_id: taskId,
    content_type: 'image/jpeg',
    data_base64: toBase64(jpegBytes()),
  });
  assert.deepEqual(denied, { ok: false, error: 'You cannot edit tasks in this circle' });
  assert.equal(store.attachments.length, 2);

  const missing = await addTaskAttachment(store, {
    task_id: 'task-missing',
    content_type: 'image/png',
    url: 'https://cdn.example/secret.png',
  });
  assert.deepEqual(missing, { ok: false, error: 'Task not found' });
});

test('add_task_attachment downloads a public https file and rejects private URLs', async () => {
  const store = memoryStore();
  const created = await createTask(store, { title: 'Photo', circle_name: 'House' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const taskId = created.data.task.id;
  const fetched: string[] = [];

  const saved = await addTaskAttachment(
    store,
    {
      task_id: taskId,
      content_type: 'image/png',
      filename: 'shot.png',
      url: 'https://cdn.example/start',
    },
    {
      resolveDns: async () => ['1.1.1.1'],
      fetch: async (input, init) => {
        const href = String(input);
        fetched.push(href);
        assert.equal(init?.redirect, 'manual');
        if (href.endsWith('/start')) {
          return new Response(null, { status: 302, headers: { location: 'https://cdn.example/shot.png' } });
        }
        return new Response(asBody(pngBytes()), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      },
    },
  );
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.data.attachment.circle_id, HOUSE);
  assert.equal(new RegExp(`^${HOUSE}/${taskId}/`).test(saved.data.attachment.path), true);
  assert.deepEqual(fetched, ['https://cdn.example/start', 'https://cdn.example/shot.png']);

  const blocked = await addTaskAttachment(
    store,
    { task_id: taskId, content_type: 'image/png', url: 'https://127.0.0.1/photo.png' },
    { fetch: async () => { throw new Error('should not fetch'); } },
  );
  assert.deepEqual(blocked, { ok: false, error: 'That URL is not allowed.' });

  const http = await addTaskAttachment(store, {
    task_id: taskId,
    content_type: 'image/png',
    url: 'http://cdn.example/shot.png',
  });
  assert.equal(http.ok, false);

  const both = await addTaskAttachment(store, {
    task_id: taskId,
    content_type: 'image/png',
    url: 'https://cdn.example/shot.png',
    data_base64: toBase64(pngBytes()),
  });
  assert.deepEqual(both, { ok: false, error: 'Pass a public https URL or base64 data, not both.' });

  const rebinding = await addTaskAttachment(
    store,
    { task_id: taskId, content_type: 'image/png', url: 'https://cdn.example/shot.png' },
    {
      resolveDns: async () => ['10.1.2.3'],
      fetch: async () => {
        throw new Error('should not fetch');
      },
    },
  );
  assert.deepEqual(rebinding, { ok: false, error: 'That URL is not allowed.' });
});

test('attachment bytes must match an allowed image or video', () => {
  assert.equal(bytesMatchContentType(jpegBytes(), 'image/jpeg'), true);
  assert.equal(bytesMatchContentType(pngBytes(), 'image/png'), true);
  assert.equal(bytesMatchContentType(mp4Bytes(), 'video/mp4'), true);
  assert.equal(bytesMatchContentType(jpegBytes(), 'image/png'), false);
  assert.equal(checkAttachmentSize(0), 'The file is empty.');
  assert.equal(checkAttachmentSize(TASK_MEDIA_MAX_BYTES), null);
  assert.equal(checkAttachmentSize(TASK_MEDIA_MAX_BYTES + 1), 'File must be 50 MB or smaller.');
});

test('update_task replaces tags and does not take a circle id', async () => {
  const store = memoryStore();
  const created = await createTask(store, { title: 'Label me', tags: ['old'], circle_name: 'House' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const updated = await updateTask(store, {
    task_id: created.data.task.id,
    tags: ['new'],
    notes: null,
  });
  assert.equal(updated.ok, true);
  if (!updated.ok) return;
  assert.deepEqual(updated.data.task.tags, ['new']);
  assert.equal(updated.data.task.notes, null);
  assert.equal(updated.data.task.circle_id, HOUSE);
});

test('list_today leaves an unticked line on its day, and add_today_item appends text or a task', async () => {
  const store = memoryStore();
  const asToday = { local_today: '2026-10-27' };
  const monday = await addTodayItem(store, { day: '2026-10-26', text: '  Buy milk  ', ...asToday });
  assert.equal(monday.ok, true);
  if (!monday.ok) return;
  assert.equal(monday.data.item.text, 'Buy milk');
  assert.equal(monday.data.item.checked_at, null);

  const tuesday = await listToday(store, { day: '2026-10-27', ...asToday });
  assert.equal(tuesday.ok, true);
  if (!tuesday.ok) return;
  assert.deepEqual(tuesday.data.items, []);
  const again = await listToday(store, { day: '2026-10-27', ...asToday });
  assert.equal(again.ok, true);
  if (!again.ok) return;
  assert.equal(again.data.items.length, 0);

  const mondayAfter = await listToday(store, { day: '2026-10-26', ...asToday });
  assert.equal(mondayAfter.ok, true);
  if (!mondayAfter.ok) return;
  assert.deepEqual(
    mondayAfter.data.items.map((item) => item.text),
    ['Buy milk'],
  );

  const created = await createTask(store, { title: 'Water the herbs' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const note = await addTodayItem(store, { day: '2026-10-27', text: 'Pack bag', ...asToday });
  assert.equal(note.ok, true);
  if (!note.ok) return;
  const linked = await addTodayItem(store, { day: '2026-10-27', task_id: created.data.task.id, ...asToday });
  assert.equal(linked.ok, true);
  if (!linked.ok) return;
  assert.equal(linked.data.item.task_title, 'Water the herbs');
  assert.equal(linked.data.item.circle_name, 'Personal');
  assert.ok(compareRank(note.data.item.rank, linked.data.item.rank) < 0);

  const duplicate = await addTodayItem(store, { day: '2026-10-27', task_id: created.data.task.id, ...asToday });
  assert.deepEqual(duplicate, { ok: false, error: 'That task is already on this day' });
  const both = await addTodayItem(store, { day: '2026-10-27', text: 'Nope', task_id: created.data.task.id, ...asToday });
  assert.deepEqual(both, { ok: false, error: 'Pass text or task_id, not both.' });
  const neither = await addTodayItem(store, { day: '2026-10-27', ...asToday });
  assert.deepEqual(neither, { ok: false, error: 'Pass text or task_id.' });
  const missing = await addTodayItem(store, { day: '2026-10-27', task_id: 'missing-task', ...asToday });
  assert.deepEqual(missing, { ok: false, error: 'Task not found' });
  const badDay = await listToday(store, { day: '27-10-2026', ...asToday });
  assert.equal(badDay.ok, false);
});

test('planning tomorrow does not prepare it, and the next morning leaves yesterday open', async () => {
  const store = memoryStore();
  store.addRoutine({ id: 'stretch', text: 'Stretch', taskId: null, days: 127, rank: 'a2' });
  const monday = await addTodayItem(store, {
    day: '2026-10-26',
    local_today: '2026-10-26',
    text: 'Buy milk',
  });
  assert.equal(monday.ok, true);
  const planned = await addTodayItem(store, {
    day: '2026-10-27',
    local_today: '2026-10-26',
    text: 'Pack bag',
  });
  assert.equal(planned.ok, true);

  const stillMonday = await listToday(store, { day: '2026-10-26', local_today: '2026-10-26' });
  assert.equal(stillMonday.ok, true);
  if (!stillMonday.ok) return;
  assert.deepEqual(
    stillMonday.data.items.map((item) => item.text),
    ['Stretch', 'Buy milk'],
  );

  const preview = await listToday(store, { day: '2026-10-27', local_today: '2026-10-26' });
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.deepEqual(
    preview.data.items.map((item) => item.text),
    ['Stretch', 'Pack bag'],
  );
  assert.equal(preview.data.items[0]?.id, 'preview:stretch');
  assert.equal(store.prepared('2026-10-27'), false);

  const morning = await listToday(store, { day: '2026-10-27', local_today: '2026-10-27' });
  assert.equal(morning.ok, true);
  if (!morning.ok) return;
  assert.deepEqual(
    morning.data.items.map((item) => item.text),
    ['Stretch', 'Pack bag'],
  );
  assert.equal(store.prepared('2026-10-27'), true);
  const mondayLeft = await listToday(store, { day: '2026-10-26', local_today: '2026-10-27' });
  assert.equal(mondayLeft.ok, true);
  if (!mondayLeft.ok) return;
  assert.equal(mondayLeft.data.items.some((item) => item.text === 'Buy milk'), true);
});

test('not today leaves the task alone, and tomorrow only moves the plan line', async () => {
  const store = memoryStore();
  store.addRoutine({ id: 'stretch', text: 'Stretch', taskId: null, days: 127, rank: 'a2' });
  const created = await createTask(store, { title: 'Water the herbs', due_date: '2026-11-02' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const taskId = created.data.task.id;
  const before = await getTask(store, { task_id: taskId });
  assert.equal(before.ok, true);
  if (!before.ok) return;

  const linked = await addTodayItem(store, {
    day: '2026-10-26',
    local_today: '2026-10-26',
    task_id: taskId,
  });
  assert.equal(linked.ok, true);
  if (!linked.ok) return;
  const note = await addTodayItem(store, {
    day: '2026-10-26',
    local_today: '2026-10-26',
    text: 'Buy milk',
  });
  assert.equal(note.ok, true);
  if (!note.ok) return;

  const opened = await listToday(store, { day: '2026-10-26', local_today: '2026-10-26' });
  assert.equal(opened.ok, true);
  if (!opened.ok) return;
  const stretch = opened.data.items.find((item) => item.routine_id === 'stretch');
  assert.ok(stretch);

  const dismissed = await dismissTodayItem(store, { item_id: linked.data.item.id });
  assert.deepEqual(dismissed, { ok: true, data: { item_id: linked.data.item.id } });
  const again = await dismissTodayItem(store, { item_id: linked.data.item.id });
  assert.equal(again.ok, true);
  const offNote = await dismissTodayItem(store, { item_id: note.data.item.id });
  assert.equal(offNote.ok, true);
  if (!stretch) return;
  const offRoutine = await dismissTodayItem(store, { item_id: stretch.id });
  assert.equal(offRoutine.ok, true);

  const stillThere = await getTask(store, { task_id: taskId });
  assert.equal(stillThere.ok, true);
  if (!stillThere.ok) return;
  assert.equal(stillThere.data.task.status, before.data.task.status);
  assert.equal(stillThere.data.task.due_date, '2026-11-02');
  assert.equal(stillThere.data.task.title, 'Water the herbs');

  const monday = await listToday(store, { day: '2026-10-26', local_today: '2026-10-26' });
  assert.equal(monday.ok, true);
  if (!monday.ok) return;
  assert.equal(monday.data.items.some((item) => item.task_id === taskId || item.text === 'Buy milk'), false);
  assert.equal(monday.data.items.some((item) => item.routine_id === 'stretch'), false);

  const putBack = await restoreTodayItem(store, { item_id: linked.data.item.id });
  assert.equal(putBack.ok, true);
  if (!putBack.ok) return;
  assert.equal(putBack.data.item.task_id, taskId);
  assert.equal(putBack.data.item.day, '2026-10-26');

  const moved = await moveTodayItem(store, {
    item_id: linked.data.item.id,
    day: '2026-10-27',
    local_today: '2026-10-26',
  });
  assert.equal(moved.ok, true);
  if (!moved.ok) return;
  assert.equal(moved.data.item.day, '2026-10-27');
  assert.equal(moved.data.item.task_id, taskId);
  const afterMove = await getTask(store, { task_id: taskId });
  assert.equal(afterMove.ok, true);
  if (!afterMove.ok) return;
  assert.equal(afterMove.data.task.due_date, '2026-11-02');
  assert.equal(afterMove.data.task.status, before.data.task.status);

  const plan = await listToday(store, { day: '2026-10-27', local_today: '2026-10-26' });
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.data.items.some((item) => item.task_id === taskId), true);
  assert.equal(store.prepared('2026-10-27'), false);
  const leftMonday = await listToday(store, { day: '2026-10-26', local_today: '2026-10-26' });
  assert.equal(leftMonday.ok, true);
  if (!leftMonday.ok) return;
  assert.equal(leftMonday.data.items.some((item) => item.task_id === taskId), false);

  const tuesday = await listToday(store, { day: '2026-10-27', local_today: '2026-10-27' });
  assert.equal(tuesday.ok, true);
  if (!tuesday.ok) return;
  assert.equal(tuesday.data.items.some((item) => item.text === 'Buy milk'), false);
  assert.equal(tuesday.data.items.some((item) => item.task_id === taskId), true);
  assert.equal(tuesday.data.items.some((item) => item.routine_id === 'stretch'), true);

  store.markTodayChecked(note.data.item.id);
  const ticked = await dismissTodayItem(store, { item_id: note.data.item.id });
  assert.deepEqual(ticked, { ok: false, error: 'Ticked lines stay on their day' });
  const tickedMove = await moveTodayItem(store, {
    item_id: note.data.item.id,
    day: shiftDay('2026-10-26', 1),
    local_today: '2026-10-26',
  });
  assert.deepEqual(tickedMove, { ok: false, error: 'Ticked lines stay on their day' });
  const preview = await moveTodayItem(store, {
    item_id: 'preview:stretch',
    day: '2026-10-27',
    local_today: '2026-10-26',
  });
  assert.equal(preview.ok, false);
});

test('open past lines stay put until they are done, moved, or dropped', async () => {
  const store = memoryStore();
  store.addRoutine({ id: 'stretch', text: 'Stretch', taskId: null, days: 127, rank: 'a9' });
  const created = await createTask(store, { title: 'Call the plumber' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const taskLine = await addTodayItem(store, {
    day: '2026-10-26',
    local_today: '2026-10-26',
    task_id: created.data.task.id,
  });
  assert.equal(taskLine.ok, true);
  if (!taskLine.ok) return;
  const milk = await addTodayItem(store, {
    day: '2026-10-25',
    local_today: '2026-10-26',
    text: 'Buy milk',
  });
  assert.equal(milk.ok, true);
  if (!milk.ok) return;
  await listToday(store, { day: '2026-10-26', local_today: '2026-10-26' });

  const review = await listOpenPastToday(store, { local_today: '2026-10-27' });
  assert.equal(review.ok, true);
  if (!review.ok) return;
  assert.deepEqual(
    review.data.items.map((item) => item.text ?? item.task_title),
    ['Call the plumber', 'Buy milk'],
  );
  assert.equal(review.data.items.some((item) => item.routine_id === 'stretch'), false);

  const done = await checkTodayItem(store, { item_id: taskLine.data.item.id });
  assert.equal(done.ok, true);
  if (!done.ok) return;
  assert.ok(done.data.item.checked_at);
  const task = await getTask(store, { task_id: created.data.task.id });
  assert.equal(task.ok, true);
  if (!task.ok) return;
  assert.equal(task.data.task.status, 'done');
  assert.equal(task.data.task.due_date, null);

  const kept = await checkTodayItem(store, { item_id: milk.data.item.id, complete_task: false });
  assert.equal(kept.ok, true);
  const movedBack = await listOpenPastToday(store, { local_today: '2026-10-27' });
  assert.equal(movedBack.ok, true);
  if (!movedBack.ok) return;
  assert.deepEqual(movedBack.data.items, []);

  const fresh = await addTodayItem(store, {
    day: '2026-10-24',
    local_today: '2026-10-27',
    text: 'Write the note',
  });
  assert.equal(fresh.ok, true);
  if (!fresh.ok) return;
  const brought = await moveTodayItem(store, {
    item_id: fresh.data.item.id,
    day: '2026-10-27',
    local_today: '2026-10-27',
  });
  assert.equal(brought.ok, true);
  if (!brought.ok) return;
  assert.equal(brought.data.item.day, '2026-10-27');
  const dropped = await addTodayItem(store, {
    day: '2026-10-23',
    local_today: '2026-10-27',
    text: 'Old errand',
  });
  assert.equal(dropped.ok, true);
  if (!dropped.ok) return;
  const off = await dismissTodayItem(store, { item_id: dropped.data.item.id });
  assert.equal(off.ok, true);
  const clear = await listOpenPastToday(store, { local_today: '2026-10-27' });
  assert.equal(clear.ok, true);
  if (!clear.ok) return;
  assert.deepEqual(clear.data.items, []);
  const preview = await checkTodayItem(store, { item_id: 'preview:stretch' });
  assert.equal(preview.ok, false);
});

test('today suggestions freeze the first set and do not backfill', async () => {
  const store = memoryStore();
  const day = '2026-11-03';
  const asOf = { local_today: day };
  async function mine(title: string, patch: Partial<TaskRecord>) {
    const created = await createTask(store, { title, circle_id: HOUSE });
    assert.equal(created.ok, true);
    if (!created.ok) throw new Error(created.error);
    Object.assign(store.tasks.find((task) => task.id === created.data.task.id)!, patch);
    return created.data.task.id;
  }
  const overdue = await mine('File the VAT', { due_date: '2026-11-01', rank: 'm' });
  const soon = await mine('Renew the domain', { due_date: '2026-11-05', rank: 'a' });
  const later = await mine('Reply to José', { status: 'in_progress', due_date: '2026-11-06', rank: 'z' });
  const drawer = await mine('Sort the drawer', { rank: 'c' });
  const finished = await mine('Already done', { status: 'done', due_date: '2026-11-01', rank: 'zz' });
  const sam = await createTask(store, { title: 'Sam’s errand', circle_id: HOUSE, assignees: ['Sam'] });
  assert.equal(sam.ok, true);
  const onToday = await mine('Already planned', { rank: 'y' });
  const added = await addTodayItem(store, { day, task_id: onToday, ...asOf });
  assert.equal(added.ok, true);

  const first = await listTodaySuggestions(store, { day, ...asOf });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.deepEqual(
    first.data.suggestions.map((item) => item.task_id),
    [later, overdue, drawer],
  );
  assert.equal(first.data.suggestions.some((item) => item.task_id === finished), false);

  const dismissed = await dismissTodaySuggestion(store, { task_id: overdue, ...asOf });
  assert.equal(dismissed.ok, true);
  const again = await listTodaySuggestions(store, { day, ...asOf });
  assert.equal(again.ok, true);
  if (!again.ok) return;
  assert.deepEqual(
    again.data.suggestions.map((item) => item.task_id),
    [later, drawer],
  );

  const linked = await addTodayItem(store, { day, task_id: soon, ...asOf });
  assert.equal(linked.ok, true);
  const brandNew = await mine('Brand new top', { due_date: '2026-10-01', rank: 'zz' });
  const afterAdd = await listTodaySuggestions(store, { day, ...asOf });
  assert.equal(afterAdd.ok, true);
  if (!afterAdd.ok) return;
  assert.deepEqual(
    afterAdd.data.suggestions.map((item) => item.task_id),
    [later, drawer],
  );

  const tomorrowDay = '2026-11-04';
  const tomorrow = await listTodaySuggestions(store, { day: tomorrowDay, ...asOf });
  assert.equal(tomorrow.ok, true);
  if (!tomorrow.ok) return;
  assert.deepEqual(
    tomorrow.data.suggestions.map((item) => item.task_id),
    [brandNew, later, overdue],
  );
  assert.equal(tomorrow.data.suggestions.some((item) => item.task_id === onToday), false);
  assert.equal(tomorrow.data.suggestions.some((item) => item.task_id === soon), false);

  const dismissedTomorrow = await dismissTodaySuggestion(store, {
    task_id: overdue,
    day: tomorrowDay,
    ...asOf,
  });
  assert.equal(dismissedTomorrow.ok, true);
  const tomorrowAgain = await listTodaySuggestions(store, { day: tomorrowDay, ...asOf });
  assert.equal(tomorrowAgain.ok, true);
  if (!tomorrowAgain.ok) return;
  assert.deepEqual(
    tomorrowAgain.data.suggestions.map((item) => item.task_id),
    [brandNew, later],
  );
  const todayUnchanged = await listTodaySuggestions(store, { day, ...asOf });
  assert.equal(todayUnchanged.ok, true);
  if (!todayUnchanged.ok) return;
  assert.deepEqual(
    todayUnchanged.data.suggestions.map((item) => item.task_id),
    [later, drawer],
  );

  const yesterday = await listTodaySuggestions(store, { day: '2026-11-02', ...asOf });
  assert.equal(yesterday.ok, true);
  if (!yesterday.ok) return;
  assert.deepEqual(yesterday.data.suggestions, []);
  assert.equal(/frozen/.test(toolDescriptions.list_today_suggestions), true);
  assert.equal(/tomorrow/.test(toolDescriptions.list_today_suggestions), true);
});

test('a plain today line becomes an action in place', async () => {
  const store = memoryStore();
  const day = '2026-11-03';
  const added = await addTodayItem(store, { day, text: '  Call the bank  ', local_today: day });
  assert.equal(added.ok, true);
  if (!added.ok) return;
  const rank = added.data.item.rank;
  const converted = await convertTodayItemToTask(store, {
    item_id: added.data.item.id,
    circle_id: HOUSE,
  });
  assert.equal(converted.ok, true);
  if (!converted.ok) return;
  assert.equal(converted.data.task.title, 'Call the bank');
  assert.equal(converted.data.task.status, 'todo');
  assert.equal(converted.data.task.circle_id, HOUSE);
  assert.equal(converted.data.task.assignee_id, ME);
  assert.equal(converted.data.item.id, added.data.item.id);
  assert.equal(converted.data.item.day, day);
  assert.equal(converted.data.item.rank, rank);
  assert.equal(converted.data.item.checked_at, null);
  assert.equal(converted.data.item.task_id, converted.data.task.id);
  assert.equal(converted.data.item.text, null);

  const again = await convertTodayItemToTask(store, { item_id: added.data.item.id, personal: true });
  assert.equal(again.ok, false);
  if (again.ok) return;
  assert.equal(/already an action/.test(again.error), true);

  const viewer = memoryStore({ houseRole: 'viewer' });
  const note = await addTodayItem(viewer, { day, text: 'Buy stamps', local_today: day });
  assert.equal(note.ok, true);
  if (!note.ok) return;
  const refused = await convertTodayItemToTask(viewer, { item_id: note.data.item.id, circle_name: 'House' });
  assert.equal(refused.ok, false);
  if (refused.ok) return;
  assert.equal(/cannot add an action/.test(refused.error), true);

  const routine = memoryStore();
  routine.addRoutine({ id: 'stretch', text: 'Stretch', taskId: null, days: 127, rank: 'a0' });
  await routine.ensureToday(day);
  const lines = await listToday(routine, { day, local_today: day });
  assert.equal(lines.ok, true);
  if (!lines.ok) return;
  const repeating = lines.data.items.find((item) => item.routine_id === 'stretch');
  assert.ok(repeating);
  const kept = await convertTodayItemToTask(routine, { item_id: repeating!.id, personal: true });
  assert.equal(kept.ok, false);
});

function memoryStore(options?: { houseRole?: Role; recentInvites?: number }): TroveStore & {
  tasks: TaskRecord[];
  attachments: AttachmentRecord[];
  calls: { counts: number; plain: number };
  setRole: (circleId: string, role: Role) => void;
  membersOf: (circleId: string) => Member[];
  addRoutine: (routine: {
    id: string;
    text: string | null;
    taskId: string | null;
    days: number;
    rank: string;
    section?: 'morning' | 'evening';
  }) => void;
  addFocus: (entry: FocusSessionEntry) => void;
  prepared: (day: string) => boolean;
  markTodayChecked: (itemId: string) => void;
  markAgent: (circleId: string, userId: string) => void;
  addMember: (circleId: string, member: Member) => void;
  addSubstep: (step: SubstepRecord) => void;
} {
  const circles: Circle[] = [
    {
      id: PERSONAL,
      name: 'Personal',
      color: 'sage',
      role: 'owner',
      is_personal: true,
      open_task_count: 0,
    },
    {
      id: HOUSE,
      name: 'House',
      color: 'terracotta',
      role: options?.houseRole ?? 'owner',
      is_personal: false,
      open_task_count: 0,
    },
  ];
  const members: Record<string, Member[]> = {
    [PERSONAL]: [{ user_id: ME, display_name: 'Luke', role: 'owner', is_agent: false }],
    [HOUSE]: [
      { user_id: ME, display_name: 'Luke', role: circles[1]?.role ?? 'owner', is_agent: false },
      { user_id: SAM, display_name: 'Sam', role: 'member', is_agent: false },
    ],
  };

  function applyAssignees(task: TaskRecord, ids: string[]) {
    const roster = Object.values(members).flat();
    task.assignees = ids.map((id) => ({
      user_id: id,
      display_name: roster.find((member) => member.user_id === id)?.display_name ?? null,
    }));
    task.assignee_id = task.assignees[0]?.user_id ?? null;
    task.assignee_name = task.assignees[0]?.display_name ?? null;
  }
  const tasks: TaskRecord[] = [];
  const projects: {
    id: string;
    circle_id: string;
    name: string;
    color: string;
    description: string | null;
    rank: string;
    archived_at: string | null;
    created_at: string;
    updated_at: string;
    member_ids: string[];
  }[] = [];
  const projectMembers: { project_id: string; user_id: string }[] = [];
  const goals: GoalRecord[] = [];
  const notes: NoteRecord[] = [];
  const substeps: SubstepRecord[] = [];
  const agentLogs: {
    id: string;
    task_id: string;
    author_id: string;
    author_name: string | null;
    body: string;
    created_at: string;
  }[] = [];
  const attachments: AttachmentRecord[] = [];
  const routineRows: {
    id: string;
    text: string | null;
    taskId: string | null;
    days: number;
    rank: string;
    active: boolean;
    section: 'morning' | 'evening';
  }[] = [];
  const pickedDays = new Set<string>();
  const focusRows: FocusSessionEntry[] = [];
  const todayItems: {
    id: string;
    day: string;
    text: string | null;
    taskId: string | null;
    routineId: string | null;
    rank: string;
    checkedAt: string | null;
    dismissedAt: string | null;
    createdAt: string;
    focused?: boolean;
  }[] = [];
  const preparedDays = new Set<string>();
  const suggestionOffers: { day: string; taskId: string; position: number; dismissed: boolean }[] = [];
  let todayCounter = 0;

  function mineActions(): MineAction[] {
    return tasks
      .filter((task) => task.assignees.some((person) => person.user_id === ME))
      .map((task) => ({
        id: task.id,
        title: task.title,
        status: task.status,
        dueDate: task.due_date,
        rank: task.rank,
        spaceId: task.circle_id,
        spaceName: task.circle_name,
        spaceColor: circles.find((circle) => circle.id === task.circle_id)?.color ?? 'sage',
      }));
  }

  function onDayTaskIds(day: string): Set<string> {
    return new Set(todayItems.flatMap((item) => (item.day === day && item.taskId ? [item.taskId] : [])));
  }

  function blockedSuggestionIds(day: string, asOf: string): Set<string> {
    const ids = onDayTaskIds(day);
    if (day !== shiftDay(asOf, 1)) return ids;
    for (const item of todayItems) {
      if (item.day === asOf && item.taskId && !item.dismissedAt) ids.add(item.taskId);
    }
    for (const routine of routineRows) {
      if (!routine.active || !routine.taskId) continue;
      for (const candidate of [asOf, day]) {
        if (!dayMatches(routine.days, candidate)) continue;
        const skipped = todayItems.some(
          (row) => row.day === candidate && row.routineId === routine.id && row.dismissedAt,
        );
        if (!skipped) ids.add(routine.taskId);
      }
    }
    return ids;
  }

  function resolveSuggestion(day: string, taskId: string | null) {
    if (!taskId) return;
    const offer = suggestionOffers.find((item) => item.day === day && item.taskId === taskId);
    if (offer) offer.dismissed = true;
  }

  function todayEntry(item: (typeof todayItems)[number]) {
    const task = tasks.find((row) => row.id === item.taskId);
    const circle = circles.find((row) => row.id === task?.circle_id);
    return {
      id: item.id,
      day: item.day,
      text: item.text,
      task_id: item.taskId,
      task_title: task?.title ?? null,
      circle_id: task?.circle_id ?? null,
      circle_name: task?.circle_name ?? null,
      circle_color: circle?.color ?? null,
      routine_id: item.routineId,
      repeat_days: null,
      rank: item.rank,
      checked_at: item.checkedAt,
      section: item.routineId
        ? (routineRows.find((routine) => routine.id === item.routineId)?.section ?? 'morning')
        : null,
      focused: Boolean(item.focused),
    };
  }
  const calls = { counts: 0, plain: 0 };
  let counter = 0;

  const store: TroveStore & {
    tasks: TaskRecord[];
    attachments: AttachmentRecord[];
    calls: { counts: number; plain: number };
    setRole: (circleId: string, role: Role) => void;
    membersOf: (circleId: string) => Member[];
    addRoutine: (routine: {
      id: string;
      text: string | null;
      taskId: string | null;
      days: number;
      rank: string;
      section?: 'morning' | 'evening';
    }) => void;
    addFocus: (entry: FocusSessionEntry) => void;
    prepared: (day: string) => boolean;
    markTodayChecked: (itemId: string) => void;
    markAgent: (circleId: string, userId: string) => void;
    addMember: (circleId: string, member: Member) => void;
    addSubstep: (step: SubstepRecord) => void;
  } = {
    userId: ME,
    tasks,
    attachments,
    addSubstep(step) {
      substeps.push(step);
    },
    async listSubsteps(taskId) {
      return substeps
        .filter((step) => step.task_id === taskId)
        .sort((a, b) => a.position - b.position)
        .map((step) => ({ ...step }));
    },
    async getSubstep(substepId) {
      const step = substeps.find((item) => item.id === substepId);
      if (!step) return null;
      // Only steps on tasks the caller can see.
      return tasks.some((task) => task.id === step.task_id) ? { ...step } : null;
    },
    async setSubstepDone(substepId, done) {
      const step = substeps.find((item) => item.id === substepId);
      if (!step) return null;
      step.done = done;
      step.done_at = done ? '2026-12-01T10:00:00.000Z' : null;
      const task = tasks.find((item) => item.id === step.task_id);
      if (task) task.substep_done_count = substeps.filter((item) => item.task_id === task.id && item.done).length;
      return { ...step };
    },
    calls,
    membersOf(circleId) {
      return (members[circleId] ?? []).map((member) => ({ ...member }));
    },
    setRole(circleId, role) {
      const circle = circles.find((item) => item.id === circleId);
      if (circle) circle.role = role;
      const roster = members[circleId];
      const mine = roster?.find((member) => member.user_id === ME);
      if (mine) mine.role = role;
    },
    async listCircles(options) {
      if (options?.includeOpenCounts) calls.counts += 1;
      else calls.plain += 1;
      return circles.map((circle) => ({ ...circle }));
    },
    async listMembers(circleId) {
      return (members[circleId] ?? []).map((member) => ({ ...member }));
    },
    async listProjects(filter) {
      return projects
        .filter((project) => (filter?.circleId ? project.circle_id === filter.circleId : true))
        .filter((project) => (filter?.includeArchived ? true : project.archived_at === null))
        .map((project) => ({
          ...project,
          member_ids: projectMembers
            .filter((row) => row.project_id === project.id)
            .map((row) => row.user_id),
        }));
    },
    async createProject(input) {
      counter += 1;
      const project = {
        id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
        circle_id: input.circleId,
        name: input.name,
        color: input.color,
        description: input.description,
        rank: 'n',
        archived_at: null,
        created_at: '2026-11-03T00:00:00.000Z',
        updated_at: '2026-11-03T00:00:00.000Z',
        member_ids: [] as string[],
      };
      projects.push(project);
      const role = circles.find((circle) => circle.id === input.circleId)?.role;
      const limited = projectMembers.some((row) => row.user_id === ME && projects.some((item) => item.id === row.project_id && item.circle_id === input.circleId));
      if (role !== 'owner' && role !== 'admin' && limited) {
        projectMembers.push({ project_id: project.id, user_id: ME });
      }
      return {
        ...project,
        member_ids: projectMembers.filter((row) => row.project_id === project.id).map((row) => row.user_id),
      };
    },
    async updateProject(id, patch) {
      const project = projects.find((item) => item.id === id);
      if (!project) return null;
      if (patch.name !== undefined) project.name = patch.name;
      if (patch.color !== undefined) project.color = patch.color;
      if (patch.description !== undefined) project.description = patch.description;
      if (patch.archived === true) project.archived_at = '2026-11-03T00:00:00.000Z';
      if (patch.archived === false) project.archived_at = null;
      return {
        ...project,
        member_ids: projectMembers.filter((row) => row.project_id === project.id).map((row) => row.user_id),
      };
    },
    async setMemberProjects(input) {
      for (let index = projectMembers.length - 1; index >= 0; index -= 1) {
        const row = projectMembers[index];
        const project = projects.find((item) => item.id === row?.project_id);
        if (row?.user_id === input.userId && project?.circle_id === input.circleId) {
          projectMembers.splice(index, 1);
        }
      }
      for (const projectId of input.projectIds) {
        projectMembers.push({ project_id: projectId, user_id: input.userId });
      }
    },
    async listTasks(filter) {
      return tasks
        .filter((task) => (filter.circleId ? task.circle_id === filter.circleId : true))
        .filter((task) =>
          filter.assigneeId ? task.assignees.some((person) => person.user_id === filter.assigneeId) : true,
        )
        .filter((task) => (filter.status ? task.status === filter.status : true))
        .filter((task) => (filter.dueOn ? task.due_date === filter.dueOn : true))
        .filter((task) => (filter.dueBefore ? task.due_date !== null && task.due_date <= filter.dueBefore : true))
        .filter((task) => (filter.dueAfter ? task.due_date !== null && task.due_date >= filter.dueAfter : true))
        .filter((task) => (filter.projectId ? task.project_id === filter.projectId : true))
        .slice(0, filter.limit);
    },
    async getTask(id) {
      return tasks.find((task) => task.id === id) ?? null;
    },
    markAgent(circleId, userId) {
      const member = members[circleId]?.find((item) => item.user_id === userId);
      if (member) member.is_agent = true;
    },
    addMember(circleId, member) {
      members[circleId] = [...(members[circleId] ?? []), member];
    },
    async handoffTask(input) {
      const task = tasks.find((item) => item.id === input.taskId);
      if (!task) throw new TroveError('Task not found');
      const roster = members[task.circle_id] ?? [];
      const caller = roster.find((member) => member.user_id === ME);
      if (!caller || caller.role === 'viewer') throw new TroveError("You can't edit this task");
      if (!task.assignees.some((person) => person.user_id === ME)) {
        throw new TroveError("This task isn't yours to hand off. Use assign_task.");
      }
      if (input.toUserId === ME) throw new TroveError('You already have this task');
      const recipient = roster.find((member) => member.user_id === input.toUserId);
      if (!recipient) throw new TroveError('That person is not in this circle');
      const status = input.status ?? (task.status === 'in_progress' ? 'in_progress' : 'todo');
      const index = task.assignees.findIndex((person) => person.user_id === ME);
      const without = task.assignees.filter((person) => person.user_id !== ME);
      if (!without.some((person) => person.user_id === input.toUserId)) {
        without.splice(Math.max(0, index), 0, {
          user_id: input.toUserId,
          display_name: recipient.display_name,
        });
      }
      applyAssignees(
        task,
        without.map((person) => person.user_id),
      );
      task.status = status;
      task.latest_handoff = {
        id: `handoff-${task.id}-${agentLogs.length}`,
        from_user_id: ME,
        from_name: caller.display_name,
        to_user_id: input.toUserId,
        to_name: recipient.display_name,
        status,
        note: input.note,
        created_at: '2026-10-27T12:00:00.000Z',
      };
      return task;
    },
    async addAgentLogEntry(taskId, body) {
      const task = tasks.find((item) => item.id === taskId);
      if (!task) throw new TroveError('Task not found');
      const existing = agentLogs.filter((entry) => entry.task_id === taskId);
      if (existing.length >= 500) throw new TroveError('This task already has 500 agent log entries');
      const roster = Object.values(members).flat();
      const author = roster.find((member) => member.user_id === ME);
      const entry = {
        id: `log-${agentLogs.length + 1}`,
        task_id: taskId,
        author_id: ME,
        author_name: author?.display_name ?? null,
        body,
        created_at: new Date(Date.UTC(2026, 9, 1, 0, 0, agentLogs.length)).toISOString(),
      };
      agentLogs.push(entry);
      task.agent_log_count = existing.length + 1;
      return entry;
    },
    async listAgentLog(taskId, limit) {
      return agentLogs
        .filter((entry) => entry.task_id === taskId)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .slice(0, limit);
    },
    async findByExternalId(externalId) {
      return tasks.find((task) => task.external_id === externalId) ?? null;
    },
    async insertTask(input: TaskWrite) {
      counter += 1;
      const circle = circles.find((item) => item.id === input.circleId);
      const task: TaskRecord = {
        id: `task-${counter}`,
        title: input.title,
        notes: input.notes,
        status: input.status,
        priority: input.priority,
        rank: 'a0',
        due_date: input.dueDate,
        circle_id: input.circleId,
        circle_name: circle?.name ?? '',
        assignee_id: null,
        assignee_name: null,
        assignees: [],
        tags: input.tags,
        external_id: input.externalId,
        project_id: input.projectId,
        repeat_unit: input.repeatUnit,
        repeat_interval: input.repeatInterval,
        repeat_weekday: input.repeatWeekday,
        recurrence_series_id: input.repeatUnit ? `task-${counter}` : null,
        latest_handoff: null,
        agent_log_count: 0,
        created_at: '2026-10-01T00:00:00.000Z',
        updated_at: '2026-10-01T00:00:00.000Z',
      };
      applyAssignees(task, input.assigneeIds);
      tasks.push(task);
      return task;
    },
    async updateTask(id, patch: TaskPatch) {
      const task = tasks.find((item) => item.id === id);
      if (!task) return null;
      if (patch.title !== undefined) task.title = patch.title;
      if (patch.notes !== undefined) task.notes = patch.notes;
      if (patch.status !== undefined) task.status = patch.status;
      if (patch.priority !== undefined) task.priority = patch.priority;
      if (patch.dueDate !== undefined) task.due_date = patch.dueDate;
      if (patch.projectId !== undefined) task.project_id = patch.projectId;
      if (patch.assigneeIds !== undefined) applyAssignees(task, patch.assigneeIds);
      if (patch.tags !== undefined) task.tags = patch.tags;
      if (patch.repeatUnit !== undefined) {
        task.repeat_unit = patch.repeatUnit;
        task.repeat_interval = patch.repeatInterval ?? 1;
        task.repeat_weekday = patch.repeatWeekday ?? null;
        if (patch.repeatUnit && !task.recurrence_series_id) task.recurrence_series_id = task.id;
      }
      return task;
    },
    async moveTask(taskId, targetCircleId): Promise<MoveResult> {
      const task = tasks.find((item) => item.id === taskId);
      if (!task) throw new TroveError('Task not found');
      const source = circles.find((item) => item.id === task.circle_id);
      const target = circles.find((item) => item.id === targetCircleId);
      const roster = members[targetCircleId] ?? [];
      const plan = planMove({
        callerSourceRole: source?.role ?? null,
        callerIsTargetMember: Boolean(target && roster.some((member) => member.user_id === ME)),
        targetExists: Boolean(target),
        sourceCircleId: task.circle_id,
        targetCircleId,
        assigneeIds: task.assignees.map((person) => person.user_id),
        targetMemberIds: roster.map((member) => member.user_id),
        tags: task.tags.map((name) => ({ name, circle_id: task.circle_id })),
      });
      if (!plan.ok) throw new TroveError(plan.error);
      const sourceId = task.circle_id;
      if (!plan.alreadyThere) {
        task.circle_id = targetCircleId;
        task.circle_name = target?.name ?? '';
        task.project_id = null;
        applyAssignees(task, plan.nextAssigneeIds);
        task.tags = [];
      }
      return {
        task_id: task.id,
        source_circle_id: sourceId,
        target_circle_id: targetCircleId,
        assignee_cleared: plan.assigneeCleared,
        already_there: plan.alreadyThere,
        tags_removed: plan.tagsRemoved,
        task,
      };
    },
    async countRecentInvites() {
      return options?.recentInvites ?? 0;
    },
    async createInvite(input): Promise<InviteResult> {
      return {
        id: 'invite-1',
        circle_id: input.circleId,
        email: input.email,
        role: input.role,
        is_agent: input.isAgent === true,
        token: 'invite-token',
        expires_at: '2026-10-15T00:00:00.000Z',
        url: inviteUrl('invite-token'),
      };
    },
    async createCircle(input) {
      counter += 1;
      const circle: Circle = {
        id: `circle-${counter}`,
        name: input.name,
        color: input.color,
        role: 'owner',
        is_personal: false,
        open_task_count: 0,
      };
      circles.push(circle);
      members[circle.id] = [{ user_id: ME, display_name: 'Luke', role: 'owner', is_agent: false }];
      return circle;
    },
    async addTaskAttachment(input) {
      counter += 1;
      const record: AttachmentRecord = {
        id: `attachment-${counter}`,
        task_id: input.taskId,
        circle_id: input.spaceId,
        path: `${input.spaceId}/${input.taskId}/00000000-0000-4000-8000-${String(counter).padStart(12, '0')}.${input.extension}`,
        media_type: input.mediaType,
        content_type: input.contentType,
        byte_length: input.bytes.byteLength,
        created_at: new Date(Date.UTC(2026, 9, 3, 0, 0, counter)).toISOString(),
      };
      attachments.push(record);
      return record;
    },
    addRoutine(routine) {
      routineRows.push({ ...routine, section: routine.section ?? 'morning', active: true });
    },
    addFocus(entry) {
      focusRows.push(entry);
    },
    async dayPicked(day) {
      return pickedDays.has(day);
    },
    async setTodayPicks(input) {
      const lines = input.itemIds.map((id) => todayItems.find((item) => item.id === id));
      for (const line of lines) {
        if (!line || line.day !== input.day || line.dismissedAt) throw new TroveError('Line not found on that day');
        if (line.routineId) throw new TroveError('Routines cannot be focus picks');
      }
      // New picks rise to the top of the day's open lines, first one highest.
      const rising = lines.filter((line) => !line!.focused);
      const top = todayItems
        .filter((row) => row.day === input.day && !row.dismissedAt && !row.routineId && !row.checkedAt)
        .filter((row) => !rising.includes(row))
        .map((row) => row.rank)
        .sort((a, b) => (a > b ? -1 : 1))[0];
      let above = top ?? null;
      for (const line of [...rising].reverse()) {
        above = rankAtTop(above);
        line!.rank = above;
      }
      for (const item of todayItems) if (item.day === input.day) item.focused = false;
      for (const line of lines) line!.focused = true;
      pickedDays.add(input.day);
    },
    async createRoutine(input) {
      todayCounter += 1;
      const id = `routine-${todayCounter}`;
      const lowest = routineRows
        .filter((routine) => routine.active && routine.section === input.section)
        .map((routine) => routine.rank)
        .sort((a, b) => (a < b ? -1 : 1))[0];
      const rank = rankAtBottom(lowest);
      routineRows.push({ id, text: input.text, taskId: null, days: input.days, rank, active: true, section: input.section });
      if (preparedDays.has(input.day) && input.day <= input.asOf && dayMatches(input.days, input.day)) {
        todayCounter += 1;
        todayItems.push({
          id: `today-${todayCounter}`,
          day: input.day,
          text: input.text,
          taskId: null,
          routineId: id,
          rank,
          checkedAt: null,
          dismissedAt: null,
          createdAt: new Date(Date.UTC(2026, 9, 27, 0, 0, todayCounter)).toISOString(),
        });
      }
      return {
        id,
        text: input.text,
        task_id: null,
        task_title: null,
        section: input.section,
        days: input.days,
        weekdays: maskToWeekdays(input.days),
        rank,
      };
    },
    async listRoutines() {
      const active = routineRows
        .filter((routine) => routine.active)
        .sort((a, b) => compareRank(a.rank, b.rank))
        .map((routine) => ({
          id: routine.id,
          text: routine.text,
          task_id: routine.taskId,
          task_title: null,
          section: routine.section,
          days: routine.days,
          weekdays: maskToWeekdays(routine.days),
          rank: routine.rank,
        }));
      return [...active.filter((r) => r.section === 'morning'), ...active.filter((r) => r.section === 'evening')];
    },
    async listFocusSessions(input) {
      const ids =
        input.taskIds ??
        todayItems.flatMap((item) => (item.day === input.day && item.taskId && !item.dismissedAt ? [item.taskId] : []));
      return focusRows.filter((row) => ids.includes(row.task_id) || row.running !== null);
    },
    prepared(day) {
      return preparedDays.has(day);
    },
    async ensureToday(day) {
      if (preparedDays.has(day)) return;
      const plan = planTodayMaterialisation({
        day,
        alreadyMaterialised: false,
        laterDayMaterialised: [...preparedDays].some((prepared) => prepared > day),
        earlierItems: todayItems.map((item) => ({
          id: item.id,
          day: item.day,
          routineId: item.routineId,
          checked: item.checkedAt !== null,
          dismissed: item.dismissedAt !== null,
          rank: item.rank,
        })),
        routines: routineRows,
      });
      if (!plan) return;
      for (const routine of plan.routines) {
        if (todayItems.some((item) => item.day === day && item.routineId === routine.routineId)) continue;
        todayCounter += 1;
        todayItems.push({
          id: `today-${todayCounter}`,
          day,
          text: routine.text,
          taskId: routine.taskId,
          routineId: routine.routineId,
          rank: routine.rank,
          checkedAt: null,
          dismissedAt: null,
          createdAt: new Date(Date.UTC(2026, 9, 27, 0, 0, todayCounter)).toISOString(),
        });
      }
      preparedDays.add(day);
    },
    async listToday(day) {
      return todayItems
        .filter((item) => item.day === day && !item.dismissedAt)
        .sort((a, b) => compareRank(a.rank, b.rank) || a.createdAt.localeCompare(b.createdAt))
        .map(todayEntry);
    },
    async listTodayPlan(day) {
      const stored = todayItems.filter((item) => item.day === day && !item.dismissedAt);
      const present = new Set(
        todayItems.filter((item) => item.day === day).flatMap((item) => (item.routineId ? [item.routineId] : [])),
      );
      const previews = routineRows
        .filter((routine) => routine.active && dayMatches(routine.days, day) && !present.has(routine.id))
        .map((routine) => ({
          id: `preview:${routine.id}`,
          day,
          text: routine.text,
          task_id: routine.taskId,
          task_title: null,
          circle_id: null,
          circle_name: null,
          circle_color: null,
          routine_id: routine.id,
          repeat_days: routine.days,
          rank: routine.rank,
          checked_at: null,
          section: routine.section,
          focused: false,
        }));
      return [...stored.map(todayEntry), ...previews].sort((a, b) => compareRank(a.rank, b.rank));
    },
    async addTodayItem(input) {
      if (input.asOf == null || input.day <= input.asOf) await this.ensureToday(input.day);
      if (input.taskId) {
        const task = tasks.find((item) => item.id === input.taskId);
        if (!task) throw new TroveError('Task not found');
        const hidden = todayItems.find(
          (item) => item.day === input.day && item.taskId === input.taskId && item.dismissedAt,
        );
        if (hidden) {
          hidden.dismissedAt = null;
          resolveSuggestion(input.day, input.taskId);
          return todayEntry(hidden);
        }
        if (todayItems.some((item) => item.day === input.day && item.taskId === input.taskId && !item.dismissedAt)) {
          throw new TroveError('That task is already on this day');
        }
        if (
          routineRows.some(
            (routine) =>
              routine.active &&
              routine.taskId === input.taskId &&
              dayMatches(routine.days, input.day) &&
              !todayItems.some(
                (item) => item.day === input.day && item.routineId === routine.id && item.dismissedAt,
              ),
          )
        ) {
          throw new TroveError('That task is already on this day');
        }
      }
      const present = new Set(
        todayItems.flatMap((item) =>
          item.day === input.day && item.routineId ? [item.routineId] : [],
        ),
      );
      const ranks = [
        ...todayItems.filter((item) => item.day === input.day).map((item) => item.rank),
        ...routineRows
          .filter((routine) => routine.active && dayMatches(routine.days, input.day) && !present.has(routine.id))
          .map((routine) => routine.rank),
      ].sort((a, b) => (a < b ? -1 : 1));
      todayCounter += 1;
      const item = {
        id: `today-${todayCounter}`,
        day: input.day,
        text: input.text,
        taskId: input.taskId,
        routineId: null,
        rank: rankAtBottom(ranks[0]),
        checkedAt: null,
        dismissedAt: null,
        createdAt: new Date(Date.UTC(2026, 9, 27, 0, 0, todayCounter)).toISOString(),
      };
      todayItems.push(item);
      resolveSuggestion(input.day, input.taskId);
      return todayEntry(item);
    },
    async dismissTodayItem(itemId) {
      const item = todayItems.find((row) => row.id === itemId);
      if (!item) throw new TroveError('Line not found');
      if (item.checkedAt) throw new TroveError('Ticked lines stay on their day');
      if (item.dismissedAt) return;
      item.dismissedAt = '2026-10-26T12:00:00.000Z';
      item.focused = false;
    },
    async restoreTodayItem(itemId) {
      const item = todayItems.find((row) => row.id === itemId);
      if (!item) throw new TroveError('Line not found');
      item.dismissedAt = null;
      return todayEntry(item);
    },
    async moveTodayItem(input) {
      const item = todayItems.find((row) => row.id === input.itemId);
      if (!item) throw new TroveError('Line not found');
      const tomorrow = shiftDay(input.asOf, 1);
      if (input.day !== input.asOf && input.day !== tomorrow) {
        throw new TroveError('You can move a line to today or tomorrow');
      }
      if (item.day === input.day && !item.dismissedAt) return todayEntry(item);
      if (input.day > input.asOf && item.checkedAt) throw new TroveError('Ticked lines stay on their day');
      if (input.day <= input.asOf) await this.ensureToday(input.day);
      if (
        item.taskId &&
        todayItems.some(
          (row) =>
            row.id !== item.id && row.day === input.day && row.taskId === item.taskId && !row.dismissedAt,
        )
      ) {
        throw new TroveError('That task is already on that day');
      }
      const lowest = todayItems
        .filter((row) => row.day === input.day && !row.dismissedAt)
        .map((row) => row.rank)
        .sort((a, b) => (a < b ? -1 : 1))[0];
      item.day = input.day;
      item.rank = rankAtBottom(lowest);
      item.dismissedAt = null;
      item.focused = false;
      if (item.routineId) {
        const routine = routineRows.find((row) => row.id === item.routineId && row.active);
        if (routine) routine.rank = item.rank;
      }
      return todayEntry(item);
    },
    async listOpenPast(day) {
      return todayItems
        .filter(
          (item) => item.day < day && item.routineId === null && item.checkedAt === null && item.dismissedAt === null,
        )
        .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : compareRank(a.rank, b.rank)))
        .slice(0, OPEN_PAST_LIMIT)
        .map(todayEntry);
    },
    async checkTodayItem(input) {
      const item = todayItems.find((row) => row.id === input.itemId);
      if (!item) throw new TroveError('Line not found');
      if (!item.checkedAt) {
        if (input.completeTask && item.taskId) {
          const task = tasks.find((row) => row.id === item.taskId);
          if (task) task.status = 'done';
        }
        item.checkedAt = '2026-10-27T21:00:00.000Z';
      }
      return todayEntry(item);
    },
    async listTodaySuggestions(input) {
      if (!isSuggestionDay(input.day, input.asOf)) return [];
      if (input.day <= input.asOf) await this.ensureToday(input.day);
      const existing = suggestionOffers.filter((offer) => offer.day === input.day);
      const resolved = resolveTodaySuggestions({
        day: input.day,
        asOf: input.asOf,
        offers: existing,
        actions: mineActions(),
        onDayTaskIds: blockedSuggestionIds(input.day, input.asOf),
      });
      if (resolved.insert) {
        for (const offer of resolved.insert) suggestionOffers.push({ ...offer, day: input.day });
      }
      return resolved.visible.map((action) => ({
        task_id: action.id,
        title: action.title,
        status: action.status,
        due_date: action.dueDate,
        circle_id: action.spaceId,
        circle_name: action.spaceName,
        circle_color: action.spaceColor,
        rank: action.rank,
      }));
    },
    async dismissTodaySuggestion(input) {
      const offer = suggestionOffers.find((item) => item.day === input.day && item.taskId === input.taskId);
      if (!offer) throw new TroveError('Suggestion not found');
      offer.dismissed = true;
    },
    async convertTodayItem(input) {
      const item = todayItems.find((row) => row.id === input.itemId);
      if (!item) throw new TroveError('Line not found');
      if (item.dismissedAt) throw new TroveError('That line is not on this day');
      if (item.taskId) throw new TroveError('That line is already an action');
      if (item.routineId) throw new TroveError('A repeating line stays as it is');
      const title = (item.text ?? '').replace(/\s+/g, ' ').trim();
      if (!title) throw new TroveError('Write the line before making it an action');
      if ([...title].length > 300) throw new TroveError('That line is too long to be an action title');
      const circle = circles.find((row) => row.id === input.circleId);
      if (!circle || (circle.role !== 'owner' && circle.role !== 'admin' && circle.role !== 'member')) {
        throw new TroveError('You cannot add an action in that circle');
      }
      const task = await this.insertTask({
        circleId: input.circleId,
        title,
        notes: null,
        status: 'todo',
        priority: null,
        dueDate: null,
        assigneeIds: [ME],
        externalId: null,
        tags: [],
        position: 1,
        projectId: null,
        repeatUnit: null,
        repeatInterval: 1,
        repeatWeekday: null,
      });
      item.text = null;
      item.taskId = task.id;
      resolveSuggestion(item.day, task.id);
      return { task, item: todayEntry(item) };
    },
    async listGoals(filter) {
      const visible = new Set(circles.map((circle) => circle.id));
      return goals
        .filter((goal) => goal.circle_id !== null && visible.has(goal.circle_id))
        .filter((goal) => (filter?.circleId ? goal.circle_id === filter.circleId : true))
        .map((goal) => ({ ...goal, project_ids: [...goal.project_ids] }));
    },
    async insertGoal(input) {
      counter += 1;
      const goal: GoalRecord = {
        id: `00000000-0000-4000-9000-${String(counter).padStart(12, '0')}`,
        circle_id: input.circleId,
        title: input.title,
        description: input.description,
        result_kind: input.resultKind,
        outcome: input.outcome,
        target_value: input.targetValue,
        current_value: input.currentValue,
        unit: input.unit,
        number_format: input.numberFormat,
        achieved_at: null,
        created_by: ME,
        created_at: `2026-12-01T00:00:${String(counter % 60).padStart(2, '0')}.000Z`,
        updated_at: '2026-12-01T00:00:00.000Z',
        project_ids: [],
      };
      goals.push(goal);
      return { ...goal };
    },
    async updateGoal(id, patch) {
      const goal = goals.find((item) => item.id === id);
      if (!goal) return null;
      if (patch.circleId !== undefined) goal.circle_id = patch.circleId;
      if (patch.title !== undefined) goal.title = patch.title;
      if (patch.description !== undefined) goal.description = patch.description;
      if (patch.outcome !== undefined) goal.outcome = patch.outcome;
      if (patch.targetValue !== undefined) goal.target_value = patch.targetValue;
      if (patch.currentValue !== undefined) goal.current_value = patch.currentValue;
      if (patch.unit !== undefined) goal.unit = patch.unit;
      if (patch.numberFormat !== undefined) goal.number_format = patch.numberFormat;
      if (patch.achieved !== undefined) goal.achieved_at = patch.achieved ? '2026-12-01T12:00:00.000Z' : null;
      return { ...goal, project_ids: [...goal.project_ids] };
    },
    async setGoalProjects(goalId, projectIds) {
      const goal = goals.find((item) => item.id === goalId);
      if (!goal) throw new TroveError('Goal not found');
      goal.project_ids = [...projectIds];
    },
    async listNotes(filter) {
      const visible = new Set(circles.map((circle) => circle.id));
      return notes
        .filter((note) => visible.has(note.circle_id))
        .filter((note) => (filter?.circleId ? note.circle_id === filter.circleId : true))
        .map((note) => ({ ...note }));
    },
    async getNote(id) {
      const note = notes.find((item) => item.id === id);
      if (!note) return null;
      const visible = circles.some((circle) => circle.id === note.circle_id);
      return visible ? { ...note } : null;
    },
    async insertNote(input) {
      counter += 1;
      const note: NoteRecord = {
        id: `00000000-0000-4000-a000-${String(counter).padStart(12, '0')}`,
        circle_id: input.circleId,
        title: input.title,
        body: input.body,
        pinned: input.pinned,
        created_by: ME,
        created_at: `2026-12-01T00:00:${String(counter % 60).padStart(2, '0')}.000Z`,
        updated_at: `2026-12-01T00:00:${String(counter % 60).padStart(2, '0')}.000Z`,
      };
      notes.push(note);
      return { ...note };
    },
    async updateNote(id, patch) {
      const note = notes.find((item) => item.id === id);
      if (!note) return null;
      if (patch.title !== undefined) note.title = patch.title;
      if (patch.body !== undefined) note.body = patch.body;
      if (patch.pinned !== undefined) note.pinned = patch.pinned;
      note.updated_at = `2026-12-02T00:00:${String((counter += 1) % 60).padStart(2, '0')}.000Z`;
      return { ...note };
    },
    async deleteNote(id) {
      const index = notes.findIndex((item) => item.id === id);
      if (index < 0) return false;
      notes.splice(index, 1);
      return true;
    },
    async addInboxItem(input) {
      const text = input.text.trim();
      if (!text) throw new TroveError('Write the line before adding it');
      counter += 1;
      return `inbox-${counter}`;
    },
    markTodayChecked(itemId: string) {
      const item = todayItems.find((row) => row.id === itemId);
      if (!item) throw new TroveError('Line not found');
      item.checkedAt = '2026-10-26T18:00:00.000Z';
    },
  };

  return store;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function asBody(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function jpegBytes(): Uint8Array {
  const bytes = new Uint8Array(16);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
}

function pngBytes(): Uint8Array {
  const bytes = new Uint8Array(16);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
}

function mp4Bytes(): Uint8Array {
  const bytes = new Uint8Array(16);
  bytes.set([0x00, 0x00, 0x00, 0x18], 0);
  bytes.set([0x66, 0x74, 0x79, 0x70], 4); // ftyp
  bytes.set([0x69, 0x73, 0x6f, 0x6d], 8); // isom
  return bytes;
}

test('goals live in a circle: create, list, link projects and reach them', async () => {
  const store = memoryStore();
  const project = await createProject(store, { circle_id: HOUSE, name: 'GetYourGuide Engagement' });
  assert.equal(project.ok, true);
  const projectId = project.ok ? project.data.project.id : '';
  const other = await createProject(store, { personal: true, name: 'Elsewhere' });
  const otherId = other.ok ? other.data.project.id : '';

  const money = await createGoal(store, {
    circle_id: HOUSE,
    title: 'Earn €12k before the end of February 2027',
    target_value: 12000,
    unit: '€',
    number_format: 'currency',
  });
  assert.equal(money.ok, true);
  if (!money.ok) return;
  assert.equal(money.data.goal.circle_id, HOUSE);
  assert.equal(money.data.goal.result_kind, 'number');
  assert.equal(money.data.goal.target_value, 12000);
  assert.equal(money.data.goal.current_value, 0);

  const written = await createGoal(store, {
    circle_id: HOUSE,
    title: 'Get the contract extended',
    outcome: 'The extension is signed',
    project_ids: [projectId],
  });
  assert.equal(written.ok, true);
  if (!written.ok) return;
  assert.deepEqual(written.data.goal.project_ids, [projectId]);

  const crossCircle = await createGoal(store, {
    circle_id: HOUSE,
    title: 'Wrong project',
    outcome: 'x',
    project_ids: [otherId],
  });
  assert.equal(crossCircle.ok, false);

  const both = await createGoal(store, { circle_id: HOUSE, title: 'Both', outcome: 'x', target_value: 3 });
  assert.equal(both.ok, false);
  const neither = await createGoal(store, { circle_id: HOUSE, title: 'Neither' });
  assert.equal(neither.ok, false);
  const zero = await createGoal(store, { circle_id: HOUSE, title: 'Zero', target_value: 0 });
  assert.equal(zero.ok, false);

  await createGoal(store, { personal: true, title: 'Personal one', outcome: 'Done' });

  const listed = await listGoals(store, { circle_id: HOUSE });
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.deepEqual(
    listed.data.goals.map((goal) => goal.title),
    ['Get the contract extended', 'Earn €12k before the end of February 2027'],
  );

  const moved = await updateGoal(store, { goal_id: money.data.goal.id, current_value: 2500 });
  assert.equal(moved.ok, true);
  if (moved.ok) assert.equal(moved.data.goal.current_value, 2500);

  const wrongField = await updateGoal(store, { goal_id: money.data.goal.id, outcome: 'nope' });
  assert.equal(wrongField.ok, false);

  const reached = await updateGoal(store, { goal_id: written.data.goal.id, reached: true });
  assert.equal(reached.ok, true);
  const after = await listGoals(store, { circle_id: HOUSE });
  if (after.ok) {
    assert.deepEqual(
      after.data.goals.map((goal) => goal.title),
      ['Earn €12k before the end of February 2027', 'Get the contract extended'],
    );
  }

  // Moving to another circle drops links to projects that stay behind.
  const relocated = await updateGoal(store, { goal_id: written.data.goal.id, circle_id: PERSONAL });
  assert.equal(relocated.ok, true);
  if (relocated.ok) {
    assert.equal(relocated.data.goal.circle_id, PERSONAL);
    assert.deepEqual(relocated.data.goal.project_ids, []);
  }
});

test('notes stay in a circle, pin to the top, and stay read-only for viewers', async () => {
  const store = memoryStore();
  const movie = await createNote(store, { circle_id: HOUSE, title: 'Movie list', body: 'Heat' });
  assert.equal(movie.ok, true);
  const deal = await createNote(store, { circle_id: HOUSE, title: 'Deal outline', body: 'Terms' });
  assert.equal(deal.ok, true);
  if (!movie.ok || !deal.ok) return;

  const pinned = await pinNote(store, { note_id: movie.data.note.id, pinned: true });
  assert.equal(pinned.ok, true);

  const listed = await listNotes(store, { circle_id: HOUSE });
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.deepEqual(
    listed.data.notes.map((note) => note.title),
    ['Movie list', 'Deal outline'],
  );

  const fetched = await getNote(store, { note_id: deal.data.note.id });
  assert.equal(fetched.ok, true);
  if (fetched.ok) assert.equal(fetched.data.note.body, 'Terms');

  const edited = await updateNote(store, { note_id: deal.data.note.id, body: 'Signed' });
  assert.equal(edited.ok, true);

  store.setRole(HOUSE, 'viewer');
  const readable = await listNotes(store, { circle_id: HOUSE });
  assert.equal(readable.ok && readable.data.notes.length, 2);
  const refused = await createNote(store, { circle_id: HOUSE, title: 'Nope' });
  assert.equal(refused.ok, false);
  const edit = await updateNote(store, { note_id: deal.data.note.id, title: 'Changed' });
  assert.equal(edit.ok, false);
  const removed = await deleteNote(store, { note_id: deal.data.note.id });
  assert.equal(removed.ok, false);

  store.setRole(HOUSE, 'owner');
  const deleted = await deleteNote(store, { note_id: deal.data.note.id });
  assert.equal(deleted.ok, true);
  const after = await listNotes(store, { circle_id: HOUSE });
  assert.equal(after.ok && after.data.notes.length, 1);
});

test('viewers read a circle\'s goals but cannot set or change them', async () => {
  const store = memoryStore();
  const goal = await createGoal(store, { circle_id: HOUSE, title: 'House goal', outcome: 'Done' });
  assert.equal(goal.ok, true);
  store.setRole(HOUSE, 'viewer');
  const listed = await listGoals(store, { circle_id: HOUSE });
  assert.equal(listed.ok && listed.data.goals.length, 1);
  const refused = await createGoal(store, { circle_id: HOUSE, title: 'Nope', outcome: 'x' });
  assert.equal(refused.ok, false);
  if (goal.ok) {
    const edit = await updateGoal(store, { goal_id: goal.data.goal.id, title: 'Changed' });
    assert.equal(edit.ok, false);
  }
});

test('agents read and tick sub-steps', async () => {
  const store = memoryStore();
  const created = await createTask(store, { title: 'Clean dishwasher', circle_id: HOUSE });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const taskId = created.data.task.id;
  const step = (id: string, title: string, position: number, extra: Partial<SubstepRecord> = {}): SubstepRecord => ({
    id,
    task_id: taskId,
    title,
    instruction: null,
    done: false,
    done_at: null,
    position,
    media: [],
    ...extra,
  });
  store.addSubstep(step('s2', 'Clean the filter', 2));
  store.addSubstep(
    step('s1', 'Replace the salt', 1, {
      instruction: 'Under the bottom basket',
      media: [{ id: 'm1', media_type: 'image', url: 'https://example.test/salt.jpg' }],
    }),
  );
  store.addSubstep(step('s3', 'Run it on intensivo', 3));

  const listed = await listSubsteps(store, { task_id: taskId });
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.deepEqual(
    listed.data.substeps.map((item) => item.title),
    ['Replace the salt', 'Clean the filter', 'Run it on intensivo'],
  );
  assert.equal(listed.data.substeps[0]?.instruction, 'Under the bottom basket');
  assert.equal(listed.data.substeps[0]?.media[0]?.media_type, 'image');

  const fetched = await getTask(store, { task_id: taskId });
  assert.equal(fetched.ok, true);
  if (fetched.ok) assert.equal(fetched.data.task.substeps.length, 3);

  const ticked = await checkSubstep(store, { substep_id: 's1' });
  assert.equal(ticked.ok, true);
  if (!ticked.ok) return;
  assert.equal(ticked.data.substep.done, true);
  assert.equal(ticked.data.substep_count, 3);
  assert.equal(ticked.data.substep_done_count, 1);

  // Ticking again is a no-op; done: false unticks.
  const again = await checkSubstep(store, { substep_id: 's1', done: true });
  assert.equal(again.ok && again.data.substep_done_count, 1);
  const unticked = await checkSubstep(store, { substep_id: 's1', done: false });
  assert.equal(unticked.ok && unticked.data.substep.done, false);

  // Ticking every step does not finish the task.
  for (const id of ['s1', 's2', 's3']) await checkSubstep(store, { substep_id: id });
  const after = await getTask(store, { task_id: taskId });
  assert.equal(after.ok && after.data.task.status, 'todo');

  const missing = await checkSubstep(store, { substep_id: 'nope' });
  assert.deepEqual(missing, { ok: false, error: 'Sub-step not found' });
  const noTask = await listSubsteps(store, { task_id: 'nope' });
  assert.deepEqual(noTask, { ok: false, error: 'Task not found' });
});

test('viewers can read sub-steps but not tick them', async () => {
  const store = memoryStore();
  const created = await createTask(store, { title: 'Clean bathroom', circle_id: HOUSE });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  store.addSubstep({
    id: 'v1',
    task_id: created.data.task.id,
    title: 'Light incense',
    instruction: null,
    done: false,
    done_at: null,
    position: 1,
    media: [],
  });
  store.setRole(HOUSE, 'viewer');
  const listed = await listSubsteps(store, { task_id: created.data.task.id });
  assert.equal(listed.ok && listed.data.substeps.length, 1);
  const blocked = await checkSubstep(store, { substep_id: 'v1' });
  assert.deepEqual(blocked, { ok: false, error: "You can't edit this task" });
});

test('sub-step tool descriptions say sub-steps, not routines', () => {
  assert.equal(/sub-steps/.test(toolDescriptions.list_substeps), true);
  assert.equal(/sub-step/.test(toolDescriptions.check_substep), true);
  assert.equal(/sub-steps/.test(toolDescriptions.get_task), true);
});

test('list_today returns the Planner order and whether picks were made', async () => {
  const store = memoryStore();
  const day = '2026-10-27';
  store.addRoutine({ id: 'water', text: 'Glass of water', taskId: null, days: 127, rank: 'a5', section: 'morning' });
  store.addRoutine({ id: 'screens', text: 'Screens off', taskId: null, days: 127, rank: 'a9', section: 'evening' });
  const a = await addTodayItem(store, { day, text: 'Email Jo', local_today: day });
  const b = await addTodayItem(store, { day, text: 'Pitch deck', local_today: day });
  assert.ok(a.ok && b.ok);
  if (!a.ok || !b.ok) return;

  const before = await listToday(store, { day, local_today: day });
  assert.ok(before.ok);
  if (!before.ok) return;
  assert.equal(before.data.picked, false);
  assert.deepEqual(
    before.data.items.map((item) => item.text),
    ['Glass of water', 'Email Jo', 'Pitch deck', 'Screens off'],
  );
  assert.equal(before.data.items[0].section, 'morning');
  assert.equal(before.data.items[3].section, 'evening');
  assert.equal(before.data.items[1].section, null);

  const set = await setTodayPicks(store, { day, local_today: day, item_ids: [b.data.item.id] });
  assert.ok(set.ok);
  if (!set.ok) return;
  assert.deepEqual(set.data.picks.map((item) => [item.text, item.focused]), [['Pitch deck', true]]);

  const after = await listToday(store, { day, local_today: day });
  assert.ok(after.ok);
  if (!after.ok) return;
  assert.equal(after.data.picked, true);
  assert.deepEqual(
    after.data.items.map((item) => item.text),
    ['Glass of water', 'Pitch deck', 'Email Jo', 'Screens off'],
  );
});

test('set_today_picks takes any number and refuses repeats, previews, routines and other days', async () => {
  const store = memoryStore();
  const day = '2026-10-27';
  store.addRoutine({ id: 'water', text: 'Water', taskId: null, days: 127, rank: 'a5' });
  const ids: string[] = [];
  for (const text of ['One', 'Two', 'Three', 'Four']) {
    const added = await addTodayItem(store, { day, text, local_today: day });
    if (added.ok) ids.push(added.data.item.id);
  }
  const four = await setTodayPicks(store, { day, local_today: day, item_ids: ids });
  assert.ok(four.ok);
  if (four.ok) assert.equal(four.data.picks.length, 4);
  const twice = await setTodayPicks(store, { day, local_today: day, item_ids: [ids[0], ids[0]] });
  assert.deepEqual(twice, { ok: false, error: 'Each line can be picked once.' });
  const preview = await setTodayPicks(store, { day, local_today: day, item_ids: ['preview:water'] });
  assert.equal(preview.ok, false);
  const later = await setTodayPicks(store, { day: '2026-10-30', local_today: day, item_ids: [ids[0]] });
  assert.deepEqual(later, { ok: false, error: 'Focus picks can be set for today or tomorrow.' });
  const listed = await listToday(store, { day, local_today: day });
  assert.ok(listed.ok);
  if (!listed.ok) return;
  const routineLine = listed.data.items.find((item) => item.routine_id === 'water');
  const routine = await setTodayPicks(store, { day, local_today: day, item_ids: [routineLine!.id] });
  assert.equal(routine.ok, false);
  const cleared = await setTodayPicks(store, { day, local_today: day, item_ids: [] });
  assert.ok(cleared.ok);
  if (cleared.ok) assert.deepEqual(cleared.data.picks, []);
});

test('a pick that moves to tomorrow is no longer a pick', async () => {
  const store = memoryStore();
  const day = '2026-10-27';
  const added = await addTodayItem(store, { day, text: 'Deck', local_today: day });
  assert.ok(added.ok);
  if (!added.ok) return;
  await setTodayPicks(store, { day, local_today: day, item_ids: [added.data.item.id] });
  const moved = await moveTodayItem(store, { item_id: added.data.item.id, day: '2026-10-28', local_today: day });
  assert.ok(moved.ok);
  if (moved.ok) assert.equal(moved.data.item.focused, false);
});

test('add_routine adds to a section, today too once prepared, and list_routines lists them', async () => {
  const store = memoryStore();
  const day = '2026-10-27'; // a Tuesday
  await listToday(store, { day, local_today: day });
  const bad = await addRoutine(store, { text: 'Yoga', section: 'noon', local_today: day });
  assert.deepEqual(bad, { ok: false, error: 'section must be morning or evening.' });
  const badDay = await addRoutine(store, { text: 'Yoga', section: 'morning', days: ['funday'], local_today: day });
  assert.equal(badDay.ok, false);

  const yoga = await addRoutine(store, { text: 'Yoga', section: 'morning', days: ['Mon', 'wednesday'], local_today: day });
  assert.ok(yoga.ok);
  if (!yoga.ok) return;
  assert.deepEqual(yoga.data.routine.weekdays, ['mon', 'wed']);
  const read = await addRoutine(store, { text: 'Read', section: 'evening', local_today: day });
  assert.ok(read.ok);
  if (!read.ok) return;
  assert.equal(read.data.routine.days, 127);

  const listed = await listToday(store, { day, local_today: day });
  assert.ok(listed.ok);
  if (!listed.ok) return;
  // Yoga is not on Tuesdays; Read is every day, so it is on today now.
  assert.deepEqual(listed.data.items.map((item) => item.text), ['Read']);
  assert.equal(listed.data.items[0].section, 'evening');

  const routines = await listRoutines(store);
  assert.ok(routines.ok);
  if (routines.ok) assert.deepEqual(routines.data.routines.map((r) => [r.text, r.section]), [['Yoga', 'morning'], ['Read', 'evening']]);
});

test('list_focus_sessions reads counts for a day or one action', async () => {
  const store = memoryStore();
  const day = '2026-10-27';
  const created = await createTask(store, { title: 'Pitch deck' });
  assert.ok(created.ok);
  if (!created.ok) return;
  await addTodayItem(store, { day, task_id: created.data.task.id, local_today: day });
  store.addFocus({ task_id: created.data.task.id, today_count: 2, total_count: 5, last_completed_at: '2026-10-27T10:30:00.000Z', running: null });
  store.addFocus({ task_id: 'elsewhere', today_count: 0, total_count: 1, last_completed_at: null, running: null });
  const all = await listFocusSessions(store, { local_today: day });
  assert.ok(all.ok);
  if (all.ok) assert.deepEqual(all.data.sessions.map((row) => [row.task_id, row.today_count]), [[created.data.task.id, 2]]);
  const one = await listFocusSessions(store, { local_today: day, task_id: 'elsewhere' });
  assert.ok(one.ok);
  if (one.ok) assert.equal(one.data.sessions[0].total_count, 1);
});

test('weekday names and masks convert both ways, and plannerOrder keeps the day as one list', () => {
  assert.equal(weekdaysToMask(undefined), 127);
  assert.equal(weekdaysToMask(['sun', 'Saturday']), 65);
  assert.deepEqual(maskToWeekdays(62), ['mon', 'tue', 'wed', 'thu', 'fri']);
  const base = {
    day: '2026-10-27',
    text: null,
    task_id: null,
    task_title: null,
    circle_id: null,
    circle_name: null,
    circle_color: null,
    repeat_days: null,
    rank: 'a0',
    checked_at: null,
  };
  const order = plannerOrder([
    { ...base, id: 'line', routine_id: null, section: null, focused: false },
    { ...base, id: 'pick', routine_id: null, section: null, focused: true },
    { ...base, id: 'eve', routine_id: 'r1', section: 'evening', focused: false },
    { ...base, id: 'morn', routine_id: 'r2', section: 'morning', focused: false },
  ]);
  // A pick is not hoisted by plannerOrder: rank decides, as for any line.
  assert.deepEqual(order.map((item) => item.id), ['morn', 'line', 'pick', 'eve']);
  assert.equal(/when the person asked you to/i.test(toolDescriptions.set_today_picks), true);
  assert.equal(/read-only/i.test(toolDescriptions.list_focus_sessions), true);
});
