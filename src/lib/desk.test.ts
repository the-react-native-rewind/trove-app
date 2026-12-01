import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addChecklistItem,
  boardColumns,
  cardNotes,
  notesWithoutChecklist,
  daysSinceActivity,
  deskViewFor,
  doneThisWeek,
  MINE_DESK_VIEWS,
  formatActivityAge,
  importancePlaces,
  isStale,
  isUntouched,
  lastActivityAt,
  loadState,
  parseChecklist,
  parseDeskView,
  planBoardDrop,
  planPeopleDrop,
  peopleDropLineIndex,
  peopleGroupIndex,
  assigneesAfterPeopleDrop,
  pressingCount,
  rankBetweenNeighbours,
  peopleLoad,
  STALE_DAYS,
  staleLabel,
  UNTOUCHED_DAYS,
  untouchedLabel,
  toggleChecklistItem,
  type DeskMember,
} from './desk';
import type { TaskWithRefs } from './types';

// A Wednesday, so "this week" started on Monday 30 Nov.
const NOW = new Date('2026-12-02T12:00:00');

function task(overrides: Partial<TaskWithRefs> & { id: string }): TaskWithRefs {
  return {
    space_id: 'space',
    title: overrides.id,
    description: null,
    status: 'todo',
    assignees: [],
    priority: null,
    rank: 'a0',
    due_date: null,
    position: 1,
    created_by: null,
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-12-02T09:00:00',
    space: null,
    project: null,
    latest_handoff: null,
    agent_log_count: 0,
    ...overrides,
  } as TaskWithRefs;
}

const luke: DeskMember = { userId: 'luke', name: 'Luke', avatarUrl: null, isAgent: false };
const fran: DeskMember = { userId: 'fran', name: 'Fran', avatarUrl: null, isAgent: false };
const bot: DeskMember = { userId: 'bot', name: 'RNRW Bot', avatarUrl: null, isAgent: true };
const person = (m: DeskMember) => ({ id: m.userId, display_name: m.name, avatar_url: null });

test('in progress with no change for five days is stale', () => {
  const quiet = task({ id: 'q', status: 'in_progress', updated_at: '2026-11-27T11:00:00' });
  assert.equal(daysSinceActivity(quiet, NOW), 5);
  assert.equal(isStale(quiet, NOW), true);
  assert.equal(staleLabel(quiet, NOW), 'Quiet 5d');
});

test('four quiet days is not stale yet', () => {
  const recent = task({ id: 'r', status: 'in_progress', updated_at: '2026-11-28T13:00:00' });
  assert.equal(isStale(recent, NOW), false);
  assert.equal(STALE_DAYS, 5);
});

test('to do and done work is never stale however old', () => {
  const old = '2026-01-01T00:00:00';
  assert.equal(isStale(task({ id: 't', status: 'todo', updated_at: old }), NOW), false);
  assert.equal(isStale(task({ id: 'd', status: 'done', updated_at: old }), NOW), false);
});

test('a recent handoff counts as activity', () => {
  const handedOver = task({
    id: 'h',
    status: 'in_progress',
    updated_at: '2026-11-01T00:00:00',
    latest_handoff: { created_at: '2026-12-01T10:00:00' } as TaskWithRefs['latest_handoff'],
  });
  assert.equal(lastActivityAt(handedOver)?.toISOString(), new Date('2026-12-01T10:00:00').toISOString());
  assert.equal(isStale(handedOver, NOW), false);
});

test('a missing timestamp is never stale', () => {
  assert.equal(isStale(task({ id: 'x', status: 'in_progress', updated_at: '' }), NOW), false);
});

test('done this week starts on Monday', () => {
  assert.equal(doneThisWeek(task({ id: 'a', status: 'done', updated_at: '2026-11-30T08:00:00' }), NOW), true);
  assert.equal(doneThisWeek(task({ id: 'b', status: 'done', updated_at: '2026-11-29T23:00:00' }), NOW), false);
  assert.equal(doneThisWeek(task({ id: 'c', status: 'todo', updated_at: '2026-12-02T08:00:00' }), NOW), false);
});

test('board columns split by status and drop older finished work', () => {
  const columns = boardColumns(
    [
      task({ id: 'todo1', rank: 'a1' }),
      task({ id: 'todo2', rank: 'a2' }),
      task({ id: 'wip', status: 'in_progress' }),
      task({ id: 'odd', status: 'blocked' }),
      task({ id: 'doneOld', status: 'done', updated_at: '2026-11-20T10:00:00' }),
      task({ id: 'doneMon', status: 'done', updated_at: '2026-11-30T10:00:00' }),
      task({ id: 'doneTue', status: 'done', updated_at: '2026-12-01T10:00:00' }),
    ],
    NOW,
  );
  assert.deepEqual(
    columns.todo.map((t) => t.id).sort(),
    ['odd', 'todo1', 'todo2'],
  );
  assert.deepEqual(columns.in_progress.map((t) => t.id), ['wip']);
  assert.deepEqual(columns.done.map((t) => t.id), ['doneTue', 'doneMon']);
});

test('importance places follow manual rank and skip done work', () => {
  const { places, total } = importancePlaces([
    task({ id: 'low', rank: 'a0' }),
    task({ id: 'high', rank: 'a5' }),
    task({ id: 'gone', rank: 'a9', status: 'done' }),
  ]);
  assert.equal(total, 2);
  assert.equal(places.high, 0);
  assert.equal(places.low, 1);
  assert.equal(places.gone, undefined);
});

test('people view: one row per member, agents last, unassigned at the end', () => {
  const rows = peopleLoad(
    [
      task({ id: 'shared', status: 'in_progress', assignees: [person(luke), person(bot)] }),
      task({ id: 'lukeNext', assignees: [person(luke)] }),
      task({ id: 'orphan' }),
      task({ id: 'botDone', status: 'done', assignees: [person(bot)], updated_at: '2026-12-01T10:00:00' }),
    ],
    [bot, fran, luke],
    NOW,
  );
  assert.deepEqual(
    rows.map((row) => row.member?.userId ?? 'unassigned'),
    ['luke', 'fran', 'bot', 'unassigned'],
  );
  const lukeRow = rows[0];
  assert.deepEqual(lukeRow.inProgress.map((t) => t.id), ['shared']);
  assert.deepEqual(lukeRow.next.map((t) => t.id), ['lukeNext']);
  assert.deepEqual(lukeRow.queue.map((t) => t.id), ['shared', 'lukeNext']);
  assert.equal(lukeRow.state, 'steady');
  assert.equal(rows[1].state, 'idle');
  assert.equal(rows[2].counts.doneThisWeek, 1);
  assert.deepEqual(rows[3].next.map((t) => t.id), ['orphan']);
});

test('people view counts overdue and stale work', () => {
  const rows = peopleLoad(
    [
      task({ id: 'late', due_date: '2026-11-15', assignees: [person(fran)] }),
      task({
        id: 'stuck',
        status: 'in_progress',
        updated_at: '2026-11-20T10:00:00',
        assignees: [person(fran)],
      }),
    ],
    [fran],
    NOW,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].counts.overdue, 1);
  assert.equal(rows[0].counts.stale, 1);
  assert.equal(rows[0].state, 'stalled');
});

test('load state reads overloaded, waiting and idle', () => {
  const base = { inProgress: 0, todo: 0, overdue: 0, stale: 0, doneThisWeek: 0 };
  assert.equal(loadState({ ...base, inProgress: 4 }), 'overloaded');
  assert.equal(loadState({ ...base, inProgress: 3 }), 'steady');
  assert.equal(loadState({ ...base, todo: 2 }), 'waiting');
  assert.equal(loadState(base), 'idle');
  assert.equal(loadState({ ...base, inProgress: 6, stale: 1 }), 'stalled');
});

test('a saved view falls back to the board', () => {
  assert.equal(parseDeskView('people'), 'people');
  assert.equal(parseDeskView('list'), 'list');
  assert.equal(parseDeskView(null), 'board');
  assert.equal(parseDeskView('kanban'), 'board');
});

test('sub-steps are read from markdown task lists and toggled in place', () => {
  const notes = 'Intro line\n- [ ] Buy stones\n- [x] Measure path\n* [ ] Rake\nnot - [ ] a step';
  const items = parseChecklist(notes);
  assert.deepEqual(
    items.map((item) => [item.text, item.done]),
    [
      ['Buy stones', false],
      ['Measure path', true],
      ['Rake', false],
    ],
  );
  const toggled = toggleChecklistItem(notes, 0);
  assert.equal(toggled, notes.replace('- [ ] Buy stones', '- [x] Buy stones'));
  assert.equal(toggleChecklistItem(toggled, 0), notes);
  assert.equal(toggleChecklistItem(notes, 9), notes);
});

test('adding a sub-step appends a new unticked line', () => {
  assert.equal(addChecklistItem(null, 'First'), '- [ ] First');
  assert.equal(addChecklistItem('Notes', ' Next '), 'Notes\n- [ ] Next');
  assert.equal(addChecklistItem('Notes\n', 'Next'), 'Notes\n- [ ] Next');
  assert.equal(addChecklistItem('Notes', '  '), 'Notes');
});

test('activity ages read as today, yesterday, days, then a date', () => {
  assert.equal(formatActivityAge('2026-12-02T08:00:00', NOW), 'Today');
  assert.equal(formatActivityAge('2026-12-01T23:00:00', NOW), 'Yesterday');
  assert.equal(formatActivityAge('2026-11-27T08:00:00', NOW), '5d ago');
  assert.equal(formatActivityAge('2026-10-03T08:00:00', NOW), '3 Oct');
});

test('My Actions offers Board and List, and a saved People view opens the board', () => {
  assert.deepEqual(MINE_DESK_VIEWS.map((view) => view.key), ['board', 'list']);
  assert.equal(deskViewFor('people', true), 'board');
  assert.equal(deskViewFor('list', true), 'list');
  assert.equal(deskViewFor('people', false), 'people');
});

test('card notes keep the words and drop checklist lines', () => {
  assert.equal(
    cardNotes('Tighten the **opener**.\n\n- [x] Rewrite the hook\n- [ ] Trim\nCheck [links](https://x.dev).'),
    'Tighten the opener. Check links.',
  );
  assert.equal(cardNotes('- [ ] Only steps\n* [x] Here'), '');
  assert.equal(cardNotes(null), '');
});

// Board drops. Display order: due-pressing first, then rank (higher first).
function column(): TaskWithRefs[] {
  return [
    task({ id: 'late', due_date: '2026-11-28', rank: 'a1' }),
    task({ id: 'soon', due_date: '2026-12-03', rank: 'a0' }),
    task({ id: 'top', rank: 'a8' }),
    task({ id: 'mid', rank: 'a5' }),
    task({ id: 'low', rank: 'a2' }),
  ];
}
const byId = (list: TaskWithRefs[], id: string) => list.find((t) => t.id === id)!;

test('two due-pressing cards lead the column', () => {
  assert.equal(pressingCount(column(), NOW), 2);
});

test('moving a card down a column ranks it between its new neighbours', () => {
  const col = column();
  // Drag "top" to sit between "mid" and "low": rest is late, soon, mid, low; slot 3.
  const drop = planBoardDrop({ column: col, dragged: byId(col, 'top'), rawIndex: 3, sameColumn: true, ordered: true, canReorder: true, now: NOW });
  assert.equal(drop.allowed, true);
  assert.equal(drop.index, 3);
  assert.ok(drop.rank! < 'a5' && drop.rank! > 'a2', drop.rank!);
});

test('a drop aimed into the due-date group snaps to the top of your order', () => {
  const col = column();
  const drop = planBoardDrop({ column: col, dragged: byId(col, 'low'), rawIndex: 0, sameColumn: true, ordered: true, canReorder: true, now: NOW });
  assert.equal(drop.index, 2);
  assert.ok(drop.rank! > 'a8', drop.rank!);
});

test('a due-soon card cannot be reordered, but can still change column', () => {
  const col = column();
  const same = planBoardDrop({ column: col, dragged: byId(col, 'soon'), rawIndex: 4, sameColumn: true, ordered: true, canReorder: true, now: NOW });
  assert.deepEqual(same, { allowed: false, index: -1, rank: null });
  const other = planBoardDrop({ column: [], dragged: byId(col, 'soon'), rawIndex: 0, sameColumn: false, ordered: true, canReorder: true, now: NOW });
  assert.deepEqual(other, { allowed: true, index: -1, rank: null });
});

test('dropping a card where it already is does nothing', () => {
  const col = column();
  const drop = planBoardDrop({ column: col, dragged: byId(col, 'mid'), rawIndex: 3, sameColumn: true, ordered: true, canReorder: true, now: NOW });
  assert.equal(drop.allowed, false);
});

test('without reorder rights a drop only changes status', () => {
  const col = column();
  assert.equal(planBoardDrop({ column: col, dragged: byId(col, 'top'), rawIndex: 4, sameColumn: true, ordered: true, canReorder: false, now: NOW }).allowed, false);
  assert.deepEqual(
    planBoardDrop({ column: col, dragged: task({ id: 'x', rank: 'a3' }), rawIndex: 3, sameColumn: false, ordered: true, canReorder: false, now: NOW }),
    { allowed: true, index: -1, rank: null },
  );
});

test('moving across columns sets status and a rank from the drop position', () => {
  const col = column();
  const drop = planBoardDrop({ column: col, dragged: task({ id: 'x', status: 'in_progress', rank: 'a0V' }), rawIndex: 3, sameColumn: false, ordered: true, canReorder: true, now: NOW });
  assert.equal(drop.allowed, true);
  assert.ok(drop.rank! < 'a8' && drop.rank! > 'a5', drop.rank!);
});

test('Done keeps finish order, so a drop there only changes status', () => {
  const drop = planBoardDrop({ column: [], dragged: task({ id: 'x' }), rawIndex: 0, sameColumn: false, ordered: false, canReorder: true, now: NOW });
  assert.deepEqual(drop, { allowed: true, index: -1, rank: null });
});

test('tied neighbours never produce an impossible key or a leap', () => {
  const manual = [task({ id: 'hi', rank: 'a5' }), task({ id: 'tieA', rank: 'a1' }), task({ id: 'tieB', rank: 'a1' })];
  const rank = rankBetweenNeighbours(manual, 2, 'space')!;
  assert.ok(rank > 'a1' && rank < 'a5', rank);
});

test('only same-circle neighbours count (My Actions mixes circles)', () => {
  const manual = [
    task({ id: 'a', rank: 'a5', space_id: 'one' }),
    task({ id: 'b', rank: 'a9', space_id: 'two' }),
    task({ id: 'c', rank: 'a2', space_id: 'one' }),
  ];
  const rank = rankBetweenNeighbours(manual, 2, 'one')!;
  assert.ok(rank > 'a2' && rank < 'a5', rank);
  assert.equal(rankBetweenNeighbours(manual, 1, 'three'), null);
});

test('a new rank never collides with a due-soon card or the other column', () => {
  // Top of the manual part is "ar"; a due-today card elsewhere already holds "as".
  const manual = [task({ id: 'kit', rank: 'ar' }), task({ id: 'x', rank: 'aq' })];
  const rank = rankBetweenNeighbours(manual, 0, 'space', ['as', 'ar', 'aq'])!;
  assert.ok(rank > 'ar' && rank < 'as', rank);
  const bottom = rankBetweenNeighbours(manual, 2, 'space', ['ap', 'ar', 'aq'])!;
  assert.ok(bottom > 'ap' && bottom < 'aq', bottom);
});

test('planBoardDrop passes the whole board as peers', () => {
  const col = [task({ id: 'kit', rank: 'ar' }), task({ id: 'audit', rank: 'an' })];
  const peers = [...col, task({ id: 'today', rank: 'as', due_date: '2026-12-02' }), task({ id: 'gone', rank: 'ar5', status: 'done' })];
  const drop = planBoardDrop({ column: col, dragged: col[1], rawIndex: 0, sameColumn: true, ordered: true, canReorder: true, peers, now: NOW });
  assert.ok(drop.rank! > 'ar' && drop.rank! < 'as', drop.rank!);
});

test('notesWithoutChecklist keeps the prose markdown and drops checklist lines', () => {
  assert.equal(
    notesWithoutChecklist('Tighten the **opener**.\n\n- [x] Rewrite\n- [ ] Trim\n\n\nSee [links](https://x.dev).'),
    'Tighten the **opener**.\n\nSee [links](https://x.dev).',
  );
  assert.equal(notesWithoutChecklist('- [ ] One\n- [x] Two'), '');
  assert.equal(notesWithoutChecklist(null), '');
});

test('isUntouched flags not-started actions untouched for UNTOUCHED_DAYS or more', () => {
  assert.equal(UNTOUCHED_DAYS, 30);
  const old = task({ id: 'old', created_at: '2026-10-01T09:00:00', updated_at: '2026-10-20T09:00:00' });
  assert.equal(isUntouched(old, NOW), true);
  assert.equal(untouchedLabel(old, NOW), 'Stale 43d');
  // 29 days is not yet stale; exactly 30 is.
  const almost = task({ id: 'a', created_at: '2026-10-01T00:00:00', updated_at: '2026-11-03T13:00:00' });
  assert.equal(isUntouched(almost, NOW), false);
  const exactly = task({ id: 'b', created_at: '2026-10-01T00:00:00', updated_at: '2026-11-02T12:00:00' });
  assert.equal(isUntouched(exactly, NOW), true);
});

test('isUntouched uses the newest of updated_at, created_at and a handoff', () => {
  const handedOver = task({
    id: 'h',
    created_at: '2026-09-01T09:00:00',
    updated_at: '2026-09-01T09:00:00',
    latest_handoff: { created_at: '2026-11-25T09:00:00' } as TaskWithRefs['latest_handoff'],
  });
  assert.equal(isUntouched(handedOver, NOW), false);
  assert.equal(isUntouched(task({ id: 'n', created_at: '2026-11-20T09:00:00', updated_at: '' }), NOW), false);
  assert.equal(isUntouched(task({ id: 'o', created_at: '2026-09-20T09:00:00', updated_at: '' }), NOW), true);
});

test('isUntouched skips started, finished, future-dated and waiting repeats', () => {
  const stamps = { created_at: '2026-08-01T09:00:00', updated_at: '2026-08-01T09:00:00' };
  assert.equal(isUntouched(task({ id: 'p', status: 'in_progress', ...stamps }), NOW), false);
  assert.equal(isUntouched(task({ id: 'd', status: 'done', ...stamps }), NOW), false);
  assert.equal(isUntouched(task({ id: 'f', due_date: '2026-12-20', ...stamps }), NOW), false);
  // Overdue still counts: it has sat past its date.
  assert.equal(isUntouched(task({ id: 'o', due_date: '2026-11-01', ...stamps }), NOW), true);
  const waiting = { ...task({ id: 'w', ...stamps }), next_occurrence_at: '2026-12-05T09:00:00' };
  assert.equal(isUntouched(waiting, NOW), false);
});


const who = (...ids: string[]) => ids.map((id) => ({ id, display_name: id, avatar_url: null }));

test('assigneesAfterPeopleDrop moves, keeps others, and handles Unassigned', () => {
  assert.equal(assigneesAfterPeopleDrop(['luke'], 'luke', 'luke'), null);
  assert.deepEqual(assigneesAfterPeopleDrop(['luke'], 'luke', 'fran'), ['fran']);
  assert.deepEqual(assigneesAfterPeopleDrop(['luke', 'maria'], 'luke', 'fran'), ['maria', 'fran']);
  // Already on the target: just drop the source.
  assert.deepEqual(assigneesAfterPeopleDrop(['luke', 'fran'], 'luke', 'fran'), ['fran']);
  assert.deepEqual(assigneesAfterPeopleDrop(['luke', 'maria'], 'luke', null), ['maria']);
  assert.deepEqual(assigneesAfterPeopleDrop(['luke'], 'luke', null), []);
  assert.deepEqual(assigneesAfterPeopleDrop([], null, 'fran'), ['fran']);
  assert.equal(assigneesAfterPeopleDrop([], null, null), null);
});

function lukeQueue(): TaskWithRefs[] {
  return [
    task({ id: 'ip-late', status: 'in_progress', due_date: '2026-11-28', rank: 'a1', assignees: who('luke') }),
    task({ id: 'ip-mid', status: 'in_progress', rank: 'a5', assignees: who('luke') }),
    task({ id: 'todo-soon', due_date: '2026-12-03', rank: 'a0', assignees: who('luke') }),
    task({ id: 'todo-top', rank: 'a8', assignees: who('luke') }),
    task({ id: 'todo-low', rank: 'a2', assignees: who('luke') }),
  ];
}

test('peopleGroupIndex maps a mixed-queue pointer onto the card\'s status group', () => {
  const queue = lukeQueue();
  // Dragging a to-do: slots 0-1 are in-progress, so they map to the start of the to-dos.
  assert.equal(peopleGroupIndex(queue, 'todo-low', 0, 'todo'), 0);
  assert.equal(peopleGroupIndex(queue, 'todo-low', 1, 'todo'), 0);
  // Slot 2 is todo-soon; slot 3 is todo-top; slot 4 is the end.
  assert.equal(peopleGroupIndex(queue, 'todo-low', 2, 'todo'), 0);
  assert.equal(peopleGroupIndex(queue, 'todo-low', 3, 'todo'), 1);
  assert.equal(peopleGroupIndex(queue, 'todo-low', 4, 'todo'), 2);
  // Dragging in-progress into the to-do section lands at the end of the in-progress group.
  assert.equal(peopleGroupIndex(queue, 'ip-mid', 0, 'in_progress'), 0);
  assert.equal(peopleGroupIndex(queue, 'ip-mid', 3, 'in_progress'), 1);
});

test('peopleDropLineIndex puts the line back in the mixed queue', () => {
  const queue = lukeQueue();
  // End of the in-progress group (without ip-mid) is before the to-dos: rest is ip-late, todo-soon, todo-low, todo-top.
  assert.equal(peopleDropLineIndex(queue, 'ip-mid', 'in_progress', 1), 1);
  // First to-do slot in that rest list is index 1 (todo-soon).
  assert.equal(peopleDropLineIndex(queue, 'ip-mid', 'todo', 0), 1);
});

test('planPeopleDrop reorders within a column using the shared rank', () => {
  const queue = lukeQueue();
  // Move todo-top to sit below todo-low (the bottom of the to-dos).
  const drop = planPeopleDrop({
    queue,
    dragged: byId(queue, 'todo-top'),
    rawIndex: 4,
    fromId: 'luke',
    toId: 'luke',
    canWrite: true,
    canReorder: true,
    now: NOW,
  });
  assert.equal(drop.allowed, true);
  assert.equal(drop.assigneeIds, null);
  assert.ok(drop.rank! < 'a2', drop.rank!);
});

test('planPeopleDrop snaps a drop aimed at due-soon to-dos to the top of your order', () => {
  const queue = lukeQueue();
  const drop = planPeopleDrop({
    queue,
    dragged: byId(queue, 'todo-low'),
    rawIndex: 0, // aimed at the top of the mixed column (in progress / also above due-soon)
    fromId: 'luke',
    toId: 'luke',
    canWrite: true,
    canReorder: true,
    now: NOW,
  });
  assert.equal(drop.allowed, true);
  // Rest of the column: ip-late, ip-mid, todo-soon, todo-top. Line sits after due-soon, at todo-top.
  assert.equal(drop.index, 3);
  assert.ok(drop.rank! > 'a8', drop.rank!);
});

test('a due-soon card cannot be reordered in place, but can move to another person', () => {
  const queue = lukeQueue();
  const same = planPeopleDrop({
    queue,
    dragged: byId(queue, 'todo-soon'),
    rawIndex: 4,
    fromId: 'luke',
    toId: 'luke',
    canWrite: true,
    canReorder: true,
    now: NOW,
  });
  assert.deepEqual(same, { allowed: false, index: -1, rank: null, assigneeIds: null });

  const other = planPeopleDrop({
    queue: [],
    dragged: byId(queue, 'todo-soon'),
    rawIndex: 0,
    fromId: 'luke',
    toId: 'fran',
    canWrite: true,
    canReorder: true,
    now: NOW,
  });
  assert.equal(other.allowed, true);
  assert.deepEqual(other.assigneeIds, ['fran']);
  assert.equal(other.rank, null);
});

test('planPeopleDrop reassigns to another person and keeps other assignees', () => {
  const dragged = task({ id: 'shared', rank: 'a4', assignees: who('luke', 'maria') });
  const drop = planPeopleDrop({
    queue: [task({ id: 'fran-1', rank: 'a6', assignees: who('fran') })],
    dragged,
    rawIndex: 1,
    fromId: 'luke',
    toId: 'fran',
    canWrite: true,
    canReorder: true,
    now: NOW,
  });
  assert.equal(drop.allowed, true);
  assert.deepEqual(drop.assigneeIds, ['maria', 'fran']);
  assert.ok(drop.rank! < 'a6', drop.rank!);
});

test('planPeopleDrop only removes the source when the target is already assigned', () => {
  const dragged = task({ id: 'shared', rank: 'a4', assignees: who('luke', 'fran') });
  const drop = planPeopleDrop({
    queue: [dragged, task({ id: 'fran-1', rank: 'a6', assignees: who('fran') })],
    dragged,
    rawIndex: 2,
    fromId: 'luke',
    toId: 'fran',
    canWrite: true,
    canReorder: true,
    now: NOW,
  });
  assert.equal(drop.allowed, true);
  assert.deepEqual(drop.assigneeIds, ['fran']);
});

test('planPeopleDrop to Unassigned clears the source person', () => {
  const dragged = task({ id: 'x', assignees: who('luke') });
  const drop = planPeopleDrop({
    queue: [],
    dragged,
    rawIndex: 0,
    fromId: 'luke',
    toId: null,
    canWrite: true,
    canReorder: true,
    now: NOW,
  });
  assert.equal(drop.allowed, true);
  assert.deepEqual(drop.assigneeIds, []);
});

test('planPeopleDrop from Unassigned adds the target person', () => {
  const dragged = task({ id: 'x', rank: 'a3', assignees: [] });
  const drop = planPeopleDrop({
    queue: [task({ id: 'fran-1', rank: 'a6', assignees: who('fran') })],
    dragged,
    rawIndex: 0,
    fromId: null,
    toId: 'fran',
    canWrite: true,
    canReorder: true,
    now: NOW,
  });
  assert.equal(drop.allowed, true);
  assert.deepEqual(drop.assigneeIds, ['fran']);
  assert.ok(drop.rank! > 'a6', drop.rank!);
});

test('without write rights a reassignment is refused; without reorder rights a same-column drop is refused', () => {
  const queue = lukeQueue();
  const move = planPeopleDrop({
    queue: [],
    dragged: byId(queue, 'todo-low'),
    rawIndex: 0,
    fromId: 'luke',
    toId: 'fran',
    canWrite: false,
    canReorder: false,
    now: NOW,
  });
  assert.equal(move.allowed, false);

  const reorder = planPeopleDrop({
    queue,
    dragged: byId(queue, 'todo-low'),
    rawIndex: 4,
    fromId: 'luke',
    toId: 'luke',
    canWrite: true,
    canReorder: false,
    now: NOW,
  });
  assert.equal(reorder.allowed, false);

  const reassignOnly = planPeopleDrop({
    queue: [],
    dragged: byId(queue, 'todo-low'),
    rawIndex: 0,
    fromId: 'luke',
    toId: 'fran',
    canWrite: true,
    canReorder: false,
    now: NOW,
  });
  assert.equal(reassignOnly.allowed, true);
  assert.deepEqual(reassignOnly.assigneeIds, ['fran']);
  assert.equal(reassignOnly.rank, null);
});

test('planPeopleDrop passes peers so a tied rank does not crash the key-between helper', () => {
  const queue = [
    task({ id: 'a', rank: 'aq', assignees: who('luke') }),
    task({ id: 'b', rank: 'aq', assignees: who('luke') }),
  ];
  const peers = [...queue, task({ id: 'c', rank: 'aq', status: 'in_progress' })];
  const drop = planPeopleDrop({
    queue,
    dragged: queue[1],
    rawIndex: 0,
    fromId: 'luke',
    toId: 'luke',
    canWrite: true,
    canReorder: true,
    peers,
    now: NOW,
  });
  assert.equal(drop.allowed, true);
  assert.ok(drop.rank !== 'aq');
  assert.ok(drop.rank);
});
