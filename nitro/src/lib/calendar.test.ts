import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  calendarEnabledKey,
  eventPassed,
  interleaveOpenDay,
  linesInDayOrder,
  meetingRowLabel,
  meetingTimeLabel,
  parsePlacement,
  placementFromDayOrder,
  placementStorageKey,
  reconcilePlacement,
  timedMeetings,
  type Meeting,
} from './calendar';

function meeting(id: string, start: string, end: string, patch: Partial<Meeting> = {}): Meeting {
  return { id, title: id, startAt: start, endAt: end, ...patch };
}

function line(id: string) {
  return { id };
}

// Before every meeting below, so ordering tests see them all still ahead.
const NOW = new Date(2026, 11, 14, 8, 0);

test('timed meetings drop all-day events and sort by start', () => {
  const events = timedMeetings([
    meeting('late', '2026-12-14T14:00:00', '2026-12-14T15:00:00'),
    meeting('allday', '2026-12-14T00:00:00', '2026-12-15T00:00:00', { allDay: true }),
    meeting('early', '2026-12-14T10:30:00', '2026-12-14T11:00:00'),
  ]);
  assert.deepEqual(
    events.map((item) => item.id),
    ['early', 'late'],
  );
});

test('unplaced actions sit before the first meeting; meetings stay chronological', () => {
  const items = interleaveOpenDay(
    [line('deck'), line('cash')],
    [
      meeting('call', '2026-12-14T14:00:00', '2026-12-14T14:30:00'),
      meeting('vet', '2026-12-14T10:30:00', '2026-12-14T11:00:00'),
    ],
    {},
    NOW,
  );
  assert.deepEqual(
    items.map((item) => item.key),
    ['deck', 'cash', 'meeting:vet', 'meeting:call'],
  );
});

test('placement puts an action after a meeting and keeps rank order inside a slot', () => {
  const items = interleaveOpenDay(
    [line('before'), line('after-vet'), line('also-after-vet'), line('after-call')],
    [
      meeting('vet', '2026-12-14T10:30:00', '2026-12-14T11:00:00'),
      meeting('call', '2026-12-14T14:00:00', '2026-12-14T15:00:00'),
    ],
    { 'after-vet': 'vet', 'also-after-vet': 'vet', 'after-call': 'call' },
    NOW,
  );
  assert.deepEqual(
    items.map((item) => item.key),
    ['before', 'meeting:vet', 'after-vet', 'also-after-vet', 'meeting:call', 'after-call'],
  );
});

test('dragging an action below a meeting writes that placement', () => {
  const start = interleaveOpenDay(
    [line('deck'), line('cash')],
    [meeting('call', '2026-12-14T14:00:00', '2026-12-14T15:00:00')],
    {},
    NOW,
  );
  const moved = [start[1]!, start[2]!, start[0]!];
  const placement = placementFromDayOrder(moved);
  assert.deepEqual(placement, { cash: null, deck: 'call' });
  const again = interleaveOpenDay([line('deck'), line('cash')], [meeting('call', '2026-12-14T14:00:00', '2026-12-14T15:00:00')], placement, NOW);
  assert.deepEqual(
    again.map((item) => item.key),
    ['cash', 'meeting:call', 'deck'],
  );
});

test('meetings never swap: a drop that lists them out of time is rebuilt in time order', () => {
  const placement = placementFromDayOrder([
    { kind: 'meeting', key: 'meeting:call', meeting: meeting('call', '2026-12-14T14:00:00', '2026-12-14T15:00:00'), passed: false },
    { kind: 'line', key: 'deck', line: line('deck') },
    { kind: 'meeting', key: 'meeting:vet', meeting: meeting('vet', '2026-12-14T10:30:00', '2026-12-14T11:00:00'), passed: false },
  ]);
  const rebuilt = interleaveOpenDay(
    [line('deck')],
    [
      meeting('call', '2026-12-14T14:00:00', '2026-12-14T15:00:00'),
      meeting('vet', '2026-12-14T10:30:00', '2026-12-14T11:00:00'),
    ],
    placement,
    NOW,
  );
  assert.deepEqual(
    rebuilt.map((item) => item.key),
    ['meeting:vet', 'meeting:call', 'deck'],
  );
});

test('a removed meeting drops its placement; a new meeting appears in time order', () => {
  const kept = reconcilePlacement({ deck: 'vet', cash: 'call', gone: 'vet' }, ['deck', 'cash'], ['call']);
  assert.deepEqual(kept, { deck: null, cash: 'call' });
  const items = interleaveOpenDay(
    [line('deck'), line('cash'), line('new')],
    [
      meeting('call', '2026-12-14T14:00:00', '2026-12-14T15:00:00'),
      meeting('standup', '2026-12-14T09:00:00', '2026-12-14T09:15:00'),
    ],
    kept,
    NOW,
  );
  assert.deepEqual(
    items.map((item) => item.key),
    ['deck', 'new', 'meeting:standup', 'meeting:call', 'cash'],
  );
});

test('passed meetings dim from their end time', () => {
  const vet = meeting('vet', '2026-12-14T10:30:00', '2026-12-14T11:00:00');
  assert.equal(eventPassed(vet, new Date(2026, 11, 14, 10, 59)), false);
  assert.equal(eventPassed(vet, new Date(2026, 11, 14, 11, 0)), true);
  const items = interleaveOpenDay([line('deck')], [vet], {}, new Date(2026, 11, 14, 11, 5));
  const row = items.find((item) => item.kind === 'meeting');
  assert.ok(row && row.kind === 'meeting' && row.passed);
});

test('ended meetings move above every open action', () => {
  const items = interleaveOpenDay(
    [line('deck'), line('cash'), line('after-call')],
    [
      meeting('vet', '2026-12-14T10:30:00', '2026-12-14T11:00:00'),
      meeting('standup', '2026-12-14T09:00:00', '2026-12-14T09:15:00'),
      meeting('call', '2026-12-14T14:00:00', '2026-12-14T15:00:00'),
    ],
    { 'after-call': 'call' },
    new Date(2026, 11, 14, 12, 0),
  );
  assert.deepEqual(
    items.map((item) => item.key),
    ['meeting:standup', 'meeting:vet', 'deck', 'cash', 'meeting:call', 'after-call'],
  );
});

test('a line placed after a meeting that has ended joins the open actions above the next one', () => {
  const items = interleaveOpenDay(
    [line('deck'), line('after-vet')],
    [
      meeting('vet', '2026-12-14T10:30:00', '2026-12-14T11:00:00'),
      meeting('call', '2026-12-14T14:00:00', '2026-12-14T15:00:00'),
    ],
    { 'after-vet': 'vet' },
    new Date(2026, 11, 14, 12, 0),
  );
  assert.deepEqual(
    items.map((item) => item.key),
    ['meeting:vet', 'deck', 'after-vet', 'meeting:call'],
  );
});

test('meeting labels are quiet time stamps', () => {
  const vet = meeting('vet', '2026-12-14T10:30:00', '2026-12-14T10:30:00', { title: 'Vet' });
  const call = meeting('call', '2026-12-14T10:30:00', '2026-12-14T11:00:00', { title: 'Call' });
  assert.equal(meetingTimeLabel(vet), '10:30');
  assert.equal(meetingRowLabel(vet), '10:30 · Vet');
  assert.equal(meetingRowLabel(call), '10:30–11:00 · Call');
});

test('placement storage survives a restart and ignores junk', () => {
  assert.equal(placementStorageKey('u1', '2026-12-14'), 'planner.meetings.u1.2026-12-14');
  assert.equal(calendarEnabledKey('u1'), 'planner.calendar.enabled.u1');
  assert.deepEqual(parsePlacement('{"deck":"vet","cash":null}'), { deck: 'vet', cash: null });
  assert.deepEqual(parsePlacement('nope'), {});
  assert.deepEqual(parsePlacement('[]'), {});
});

test('line order among meetings is the action drag order', () => {
  const items = interleaveOpenDay(
    [line('a'), line('b')],
    [meeting('vet', '2026-12-14T10:30:00', '2026-12-14T11:00:00')],
    { b: 'vet' },
    NOW,
  );
  assert.deepEqual(
    linesInDayOrder(items).map((item) => item.id),
    ['a', 'b'],
  );
});
