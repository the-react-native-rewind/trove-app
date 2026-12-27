import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  breakBannerText,
  breakSuggestion,
  breakSuggestions,
  canFocus,
  cleanFocusMinutes,
  circleLines,
  circleRow,
  formatRemaining,
  minutesElapsed,
  remainingMs,
  runningSession,
  sessionMinutes,
  sessionProgress,
  showsCircles,
} from './focus';
import type { TodayLine } from './today';

function line(id: string, patch: Partial<TodayLine> = {}): TodayLine {
  return {
    id,
    day: '2026-12-14',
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

const START = '2026-12-14T10:00:00.000Z';
const END = '2026-12-14T10:30:00.000Z';

test('remaining time counts down to ends_at and never goes negative', () => {
  const start = Date.parse(START);
  assert.equal(remainingMs(END, start), 30 * 60 * 1000);
  assert.equal(remainingMs(END, start + 29 * 60 * 1000 + 30 * 1000), 30 * 1000);
  assert.equal(remainingMs(END, Date.parse(END) + 5000), 0);
  assert.equal(remainingMs('nope', start), 0);
});

test('a device clock running ahead shows less time, never below zero', () => {
  const skewed = Date.parse(START) + 31 * 60 * 1000;
  assert.equal(remainingMs(END, skewed), 0);
  assert.equal(sessionProgress(START, END, skewed), 1);
});

test('progress runs from 0 to 1', () => {
  const start = Date.parse(START);
  assert.equal(sessionProgress(START, END, start), 0);
  assert.equal(sessionProgress(START, END, start + 15 * 60 * 1000), 0.5);
  assert.equal(sessionProgress(START, END, start - 1000), 0);
});

test('mm:ss rounds up so the last second still shows', () => {
  assert.equal(formatRemaining(30 * 60 * 1000), '30:00');
  assert.equal(formatRemaining(12 * 60 * 1000 + 41 * 1000), '12:41');
  assert.equal(formatRemaining(400), '00:01');
  assert.equal(formatRemaining(0), '00:00');
});

test('circle row: filled today, lifetime note only when more than today', () => {
  assert.deepEqual(circleRow({ todayCount: 2, totalCount: 2 }, false), { filled: 2, running: false, lifetime: null });
  assert.equal(circleRow({ todayCount: 2, totalCount: 7 }, true).lifetime, '7 sessions so far');
  assert.equal(circleRow({ todayCount: 0, totalCount: 1 }, false).lifetime, '1 session so far');
  assert.deepEqual(circleRow(null, false), { filled: 0, running: false, lifetime: null });
});

test('circles wrap after eight', () => {
  assert.deepEqual(circleLines(0), []);
  assert.deepEqual(circleLines(8), [8]);
  assert.deepEqual(circleLines(11), [8, 3]);
});

test('who gets circles: a linked action once focused on, never quick items or routines', () => {
  const action = line('action', { taskId: 't2' });
  const quick = line('quick');
  const routineLine = line('routine', { taskId: 't3', routineId: 'r' });
  assert.equal(showsCircles(action, null), false);
  assert.equal(showsCircles(action, { todayCount: 0, totalCount: 0, runningId: null }), false);
  assert.equal(showsCircles(action, { todayCount: 0, totalCount: 0, runningId: 's' }), true);
  assert.equal(showsCircles(action, { todayCount: 0, totalCount: 2, runningId: null }), true);
  assert.equal(showsCircles(quick, { todayCount: 3, totalCount: 3, runningId: null }), false);
  assert.equal(showsCircles(routineLine, { todayCount: 3, totalCount: 3, runningId: null }), false);
  assert.equal(canFocus(action), true);
  assert.equal(canFocus(quick), false);
  assert.equal(canFocus(routineLine), false);
});

test('break suggestion: first open quick item in the day, then an action', () => {
  const lines = [
    line('routine', { routineId: 'r', section: 'morning' }),
    line('pick', { taskId: 't1', focused: true, rank: 'a7' }),
    line('action', { taskId: 't2', rank: 'a9' }),
    line('done-quick', { rank: 'a8', checkedAt: '2026-12-14T09:00:00.000Z' }),
    line('call', { rank: 'a5' }),
    line('cash', { rank: 'a3' }),
  ];
  assert.deepEqual(
    breakSuggestions(lines).map((item) => item.id),
    ['call', 'cash', 'action', 'pick'],
  );
  assert.equal(breakSuggestion(lines)?.id, 'call');
  assert.equal(breakSuggestion(lines, 1)?.id, 'cash');
  assert.equal(breakSuggestion(lines, 4)?.id, 'call', 'Next cycles');
  assert.equal(breakSuggestion([line('done', { checkedAt: '2026-12-14T09:00:00.000Z' })]), null);
});

test('banner copy', () => {
  assert.equal(breakBannerText(null), 'Break for 5 minutes.');
  assert.equal(breakBannerText(line('Call Nikiri')), 'Nice — break for 5 minutes. Quick one? Call Nikiri');
});

test('session length: the stepper range and a running session keeps its own length', () => {
  assert.equal(cleanFocusMinutes(undefined), 30);
  assert.equal(cleanFocusMinutes(45), 45);
  assert.equal(cleanFocusMinutes(47), 45);
  assert.equal(cleanFocusMinutes(5), 15);
  assert.equal(cleanFocusMinutes(120), 90);
  assert.equal(sessionMinutes(START, END), 30);
  assert.equal(sessionMinutes(START, '2026-12-14T10:45:00.000Z'), 45);
});

test('the running session is read from focus state', () => {
  assert.equal(runningSession([]), null);
  assert.deepEqual(
    runningSession([
      { taskId: 'a', todayCount: 1, totalCount: 1, runningId: null, runningStartedAt: null, runningEndsAt: null, lastCompletedAt: null },
      { taskId: 'b', todayCount: 0, totalCount: 0, runningId: 's', runningStartedAt: START, runningEndsAt: END, lastCompletedAt: null },
    ]),
    { id: 's', taskId: 'b', startedAt: START, endsAt: END },
  );
  assert.equal(minutesElapsed(START, Date.parse(START) + 12 * 60 * 1000 + 20 * 1000), 12);
});
