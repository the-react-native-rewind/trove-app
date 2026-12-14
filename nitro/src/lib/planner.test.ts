import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  buildPlannerRows,
  dayOrder,
  defaultRepeatSection,
  foldState,
  foldStorageKey,
  foldedLabel,
  focusedLines,
  guardrail,
  lineZone,
  linesTowardCap,
  minutesOfDay,
  risingRanks,
  suggestSection,
  togglePick,
  type PlannerRow,
} from './planner';
import type { TodayLine } from './today';

const DAY = '2026-12-14';

function line(id: string, patch: Partial<TodayLine> = {}): TodayLine {
  return {
    id,
    day: DAY,
    text: id,
    taskId: null,
    taskTitle: null,
    taskStatus: null,
    spaceId: null,
    spaceName: null,
    spaceColor: null,
    routineId: null,
    repeatDays: null,
    routineActive: false,
    rank: 'a0',
    checkedAt: null,
    createdAt: '2026-12-14T08:00:00.000Z',
    section: null,
    focused: false,
    ...patch,
  };
}

function routine(id: string, section: 'morning' | 'evening', rank: string, patch: Partial<TodayLine> = {}): TodayLine {
  return line(id, { routineId: `r-${id}`, routineActive: true, repeatDays: 127, section, rank, ...patch });
}

function keys(rows: readonly PlannerRow[]): string[] {
  return rows.map((row) => row.key);
}

const base = {
  picked: false,
  folded: { morning: false, evening: false },
  pickable: true,
};

test('one list: morning, the pick step, the day, evening; no Today’s 3 or rest captions', () => {
  const rows = buildPlannerRows({
    ...base,
    lines: [
      line('email', { rank: 'a5' }),
      routine('water', 'morning', 'a9'),
      routine('plan', 'evening', 'a8'),
      line('deck', { taskId: 't1', focused: true, rank: 'a1' }),
      routine('yoga', 'morning', 'a7'),
      line('cash', { rank: 'a3' }),
    ],
  });
  assert.deepEqual(keys(rows), [
    'header:morning',
    'water',
    'yoga',
    'step:pick',
    'email',
    'cash',
    'deck',
    'header:evening',
    'plan',
  ]);
});

test('a pick is a mark on a line: it keeps its own place in the day', () => {
  const rows = buildPlannerRows({
    ...base,
    picked: true,
    lines: [routine('water', 'morning', 'z1'), line('a', { rank: 'a9' }), line('b', { rank: 'a5', focused: true }), line('c', { rank: 'a1' })],
  });
  assert.deepEqual(
    keys(rows).filter((key) => !key.startsWith('header') && !key.startsWith('step') && key !== 'water'),
    ['a', 'b', 'c'],
  );
  const step = rows.find((row) => row.kind === 'pickStep');
  assert.ok(step && step.kind === 'pickStep' && step.done && step.picked === 1);
});

test('ticking a work item never moves it into or above the morning', () => {
  const rows = buildPlannerRows({
    ...base,
    lines: [
      routine('water', 'morning', 'a9'),
      routine('yoga', 'morning', 'a8'),
      line('kitchen', { rank: 'a1', checkedAt: '2026-12-14T09:00:00.000Z' }),
      line('cash', { rank: 'a5' }),
    ],
  });
  const order = keys(rows);
  assert.ok(order.indexOf('kitchen') > order.indexOf('step:pick'));
  assert.ok(order.indexOf('kitchen') < order.indexOf('cash'), 'the day keeps ticked-first');
});

test('ticked routines stay in place inside their section', () => {
  const rows = buildPlannerRows({
    ...base,
    lines: [
      routine('water', 'morning', 'a9'),
      routine('yoga', 'morning', 'a8', { checkedAt: '2026-12-14T09:00:00.000Z' }),
      routine('run', 'morning', 'a7'),
    ],
  });
  assert.deepEqual(keys(rows).slice(0, 4), ['header:morning', 'water', 'yoga', 'run']);
});

test('a new line at the bottom of the day sits above the evening', () => {
  const rows = buildPlannerRows({
    ...base,
    lines: [routine('plan', 'evening', 'a9'), line('new', { rank: 'Zz' })],
  });
  const order = keys(rows);
  assert.ok(order.indexOf('new') < order.indexOf('header:evening'));
});

test('a routine with no section yet is morning; everything else is the day', () => {
  assert.equal(lineZone(line('x', { routineId: 'r', section: null })), 'morning');
  assert.equal(lineZone(line('x', { focused: true })), 'day');
  assert.equal(lineZone(line('x')), 'day');
});

test('folded morning hides its lines and the pick step; the day stays', () => {
  const lines = [routine('water', 'morning', 'a9'), line('deck', { focused: true, rank: 'a5' }), line('cash', { rank: 'a1' })];
  const rows = buildPlannerRows({ ...base, folded: { morning: true, evening: false }, lines });
  assert.deepEqual(keys(rows), ['header:morning', 'deck', 'cash']);
  const header = rows[0];
  assert.ok(header.kind === 'header' && header.folded && !header.needsPicks);
});

test('past days show no pick step', () => {
  const rows = buildPlannerRows({ ...base, pickable: false, lines: [routine('water', 'morning', 'a9'), line('cash')] });
  assert.ok(!keys(rows).includes('step:pick'));
});

test('the pick step is done when picks exist or picked_at is set', () => {
  const open = buildPlannerRows({ ...base, lines: [line('cash')] });
  const step = open.find((row) => row.kind === 'pickStep');
  assert.ok(step && step.kind === 'pickStep' && !step.done);
  const picked = buildPlannerRows({ ...base, picked: true, lines: [routine('water', 'morning', 'a9'), line('cash')] });
  const done = picked.find((row) => row.kind === 'pickStep');
  assert.ok(done && done.kind === 'pickStep' && done.done && done.picked === 0);
});

test('morning ghost row shows for someone with no morning routines', () => {
  const rows = buildPlannerRows({ ...base, morningGhost: true, lines: [line('cash')] });
  assert.deepEqual(keys(rows).slice(0, 3), ['header:morning', 'ghost:morning', 'step:pick']);
});

test('the evening header stays on pickable days even with no evening routines', () => {
  const rows = buildPlannerRows({ ...base, eveningAlways: true, lines: [line('cash')] });
  assert.equal(keys(rows).at(-1), 'header:evening');
  const past = buildPlannerRows({ ...base, pickable: false, eveningAlways: true, lines: [line('cash')] });
  assert.ok(!keys(past).includes('header:evening'));
});

test('the guardrail row sits at the end of the day, above the evening', () => {
  const rows = buildPlannerRows({
    ...base,
    guardrail: '8 planned',
    lines: [line('cash'), routine('plan', 'evening', 'a1')],
  });
  const order = keys(rows);
  assert.equal(order.indexOf('guardrail'), order.indexOf('header:evening') - 1);
});

test('tomorrow previews sit in their sections like stored rows', () => {
  const rows = buildPlannerRows({
    ...base,
    lines: [routine('water', 'morning', 'a9', { virtual: true }), routine('plan', 'evening', 'a8', { virtual: true })],
  });
  assert.deepEqual(keys(rows), ['header:morning', 'water', 'step:pick', 'header:evening', 'plan']);
});

test('day order: ticked first in tick order, then open by rank', () => {
  const order = dayOrder([
    line('late', { rank: 'a1', checkedAt: '2026-12-14T11:00:00.000Z' }),
    line('open-low', { rank: 'a1' }),
    line('early', { rank: 'a9', checkedAt: '2026-12-14T09:00:00.000Z' }),
    line('open-high', { rank: 'a9' }),
  ]);
  assert.deepEqual(
    order.map((item) => item.id),
    ['early', 'late', 'open-high', 'open-low'],
  );
});

test('picks have no limit: two, five, six', () => {
  let picks: string[] = [];
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) picks = togglePick(picks, id);
  assert.equal(picks.length, 6);
  assert.deepEqual(togglePick(picks, 'c'), ['a', 'b', 'd', 'e', 'f']);
  const lines = ['a', 'b', 'c', 'd', 'e'].map((id, i) => line(id, { focused: i !== 2, rank: `a${9 - i}` }));
  assert.deepEqual(
    focusedLines(lines).map((item) => item.id),
    ['a', 'b', 'd', 'e'],
  );
});

test('new picks rise above the top open line once; earlier picks keep their place', () => {
  const lines = [
    line('top', { rank: 'a9' }),
    line('kept', { rank: 'a5', focused: true }),
    line('x', { rank: 'a3' }),
    line('y', { rank: 'a1' }),
    line('done', { rank: 'b5', checkedAt: '2026-12-14T09:00:00.000Z' }),
    routine('water', 'morning', 'z9'),
  ];
  const ranks = risingRanks(lines, ['kept', 'y', 'x']);
  assert.equal(ranks.kept, undefined);
  assert.ok(ranks.y > 'a9', 'above the top open line, ignoring ticked lines and routines');
  assert.ok(ranks.y > ranks.x, 'the first new pick is highest');
  const next = lines.map((item) => ({ ...item, rank: ranks[item.id] ?? item.rank, focused: ['kept', 'y', 'x'].includes(item.id) }));
  const order = dayOrder(next.filter((item) => !item.routineId)).map((item) => item.id);
  assert.deepEqual(order, ['done', 'y', 'x', 'top', 'kept']);
  assert.deepEqual(risingRanks(next, ['kept', 'y', 'x']), {}, 'picking again does not move anything');
});

test('fold: morning folds on the first non-routine tick or a focus session', () => {
  const now = new Date(2026, 11, 14, 10, 0);
  const lines = [routine('water', 'morning', 'a9'), line('cash')];
  const open = foldState({ now, day: DAY, today: DAY, lines, focusStarted: false, eveningStartsAt: '18:00' });
  assert.equal(open.morning, false);
  const ticked = foldState({
    now,
    day: DAY,
    today: DAY,
    lines: [routine('water', 'morning', 'a9'), line('cash', { checkedAt: 'x' })],
    focusStarted: false,
    eveningStartsAt: '18:00',
  });
  assert.equal(ticked.morning, true);
  assert.equal(ticked.morningTrigger, 'auto_tick');
  const focused = foldState({ now, day: DAY, today: DAY, lines, focusStarted: true, eveningStartsAt: '18:00' });
  assert.equal(focused.morningTrigger, 'auto_focus');
  const ticking = foldState({
    now,
    day: DAY,
    today: DAY,
    lines: [routine('water', 'morning', 'a9', { checkedAt: 'x' }), line('cash')],
    focusStarted: false,
    eveningStartsAt: '18:00',
  });
  assert.equal(ticking.morning, false, 'ticking a routine does not fold the morning');
});

test('fold: a manual override wins for that day', () => {
  const now = new Date(2026, 11, 14, 10, 0);
  const lines = [line('cash', { checkedAt: 'x' })];
  const state = foldState({
    now,
    day: DAY,
    today: DAY,
    lines,
    focusStarted: false,
    eveningStartsAt: '18:00',
    override: { morning: 'open', evening: 'open' },
  });
  assert.equal(state.morning, false);
  assert.equal(state.evening, false);
});

test('fold: evening opens at its start time or when everything else is ticked', () => {
  const lines = [line('cash')];
  const before = foldState({ now: new Date(2026, 11, 14, 17, 59), day: DAY, today: DAY, lines, focusStarted: false, eveningStartsAt: '18:00' });
  const at = foldState({ now: new Date(2026, 11, 14, 18, 0), day: DAY, today: DAY, lines, focusStarted: false, eveningStartsAt: '18:00:00' });
  assert.equal(before.evening, true);
  assert.equal(at.evening, false);
  const done = foldState({
    now: new Date(2026, 11, 14, 12, 0),
    day: DAY,
    today: DAY,
    lines: [line('cash', { checkedAt: 'x' })],
    focusStarted: false,
    eveningStartsAt: '20:30',
  });
  assert.equal(done.evening, false);
  const empty = foldState({ now: new Date(2026, 11, 14, 12, 0), day: DAY, today: DAY, lines: [], focusStarted: false, eveningStartsAt: '18:00' });
  assert.equal(empty.evening, true, 'an empty day is not "everything ticked"');
});

test('fold: other days are open', () => {
  const state = foldState({
    now: new Date(2026, 11, 14, 22, 0),
    day: '2026-12-15',
    today: DAY,
    lines: [line('cash', { checkedAt: 'x' })],
    focusStarted: true,
    eveningStartsAt: '18:00',
  });
  assert.deepEqual(state, { morning: false, evening: false, morningTrigger: null });
});

test('fold labels and keys', () => {
  assert.equal(foldedLabel('morning', { done: 4, total: 6 }), 'Morning · 4 of 6');
  assert.equal(foldStorageKey('u1', DAY, 'evening'), 'planner.fold.u1.2026-12-14.evening');
  assert.equal(minutesOfDay('18:30:00'), 18 * 60 + 30);
  assert.equal(minutesOfDay('nonsense'), 18 * 60);
});

test('suggestSection: median local tick hour, at least three ticks, DST-safe', () => {
  // Europe/Madrid is UTC+1 in winter, UTC+2 in summer.
  const morning = ['2026-12-01T08:30:00Z', '2026-12-02T09:00:00Z', '2026-12-03T10:00:00Z'];
  assert.equal(suggestSection(morning, 'Europe/Madrid'), 'morning');
  const evening = ['2026-12-01T19:30:00Z', '2026-12-02T20:00:00Z', '2026-12-03T09:00:00Z'];
  assert.equal(suggestSection(evening, 'Europe/Madrid'), 'evening');
  // 13:30 UTC is 15:30 in Madrid summer time (evening) and 14:30 in winter (morning).
  assert.equal(suggestSection(['2026-07-01T13:30:00Z', '2026-07-02T13:30:00Z', '2026-07-03T13:30:00Z'], 'Europe/Madrid'), 'evening');
  assert.equal(suggestSection(['2026-01-01T13:30:00Z', '2026-01-02T13:30:00Z', '2026-01-03T13:30:00Z'], 'Europe/Madrid'), 'morning');
  assert.equal(suggestSection(['2026-12-01T20:00:00Z', '2026-12-02T20:00:00Z'], 'Europe/Madrid'), null);
});

test('repeat sheet default section follows the time of day', () => {
  assert.equal(defaultRepeatSection(new Date(2026, 11, 14, 14, 59)), 'morning');
  assert.equal(defaultRepeatSection(new Date(2026, 11, 14, 15, 0)), 'evening');
});

test('guardrail: default 5 without history, personal p75 with seven days', () => {
  assert.equal(guardrail(5, null).show, false);
  const over = guardrail(8, { sampleDays: 3, p25: 1, median: 2, p75: 3 });
  assert.equal(over.show, true);
  assert.equal(over.text, '8 planned — a focused day is usually 3 to 5');
  assert.equal(over.personalised, false);
  const personal = guardrail(8, { sampleDays: 12, p25: 4, median: 4, p75: 5 });
  assert.equal(personal.threshold, 5);
  assert.equal(personal.text, '8 planned — you usually finish about 4–5');
  assert.equal(guardrail(5, { sampleDays: 12, p25: 4, median: 4, p75: 5 }).show, false);
  assert.equal(guardrail(6, { sampleDays: 12, p25: 4, median: 4, p75: 4.25 }).text, '6 planned — you usually finish about 4');
});

test('the free cap counts only non-routine lines', () => {
  assert.equal(linesTowardCap([line('a'), routine('b', 'morning', 'a1'), routine('c', 'evening', 'a1', { virtual: true })]), 1);
});

test('migration 0045 adds sections, focus marks, session length and keeps old call shapes', () => {
  const sql = readFileSync(new URL('../../../supabase/migrations/0045_planner_best_day.sql', import.meta.url), 'utf8');
  assert.ok(/section text not null default 'morning'/.test(sql));
  assert.ok(/evening_starts_at time not null default '18:00'/.test(sql));
  assert.ok(/focus_sessions_one_running_idx[\s\S]*where status = 'running'/.test(sql));
  assert.ok(/drop function if exists public\.set_today_repeat\(uuid, smallint\)/.test(sql));
  assert.ok(/p_section text default null/.test(sql));
  assert.ok(/set day = p_day, rank = v_rank, dismissed_at = null, focused_at = null/.test(sql));
  assert.ok(/focus_minutes smallint not null default 30/.test(sql));
  assert.ok(!/focus_slot/.test(sql));
  assert.ok(!/create policy[^;]*on public\.focus_sessions[^;]*for (insert|update|delete|all)/.test(sql));
});
