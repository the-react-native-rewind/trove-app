import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayEndsLabel, localToday } from './today';

test('the day turns over at the day-end hour, not midnight', () => {
  assert.equal(localToday(new Date(2026, 11, 21, 0, 30), 4), '2026-12-20');
  assert.equal(localToday(new Date(2026, 11, 21, 3, 59), 4), '2026-12-20');
  assert.equal(localToday(new Date(2026, 11, 21, 4, 0), 4), '2026-12-21');
  assert.equal(localToday(new Date(2026, 11, 21, 0, 30), 0), '2026-12-21');
});

test('crosses month and year ends', () => {
  assert.equal(localToday(new Date(2027, 0, 1, 2, 0), 4), '2026-12-31');
  assert.equal(localToday(new Date(2026, 2, 1, 1, 0), 3), '2026-02-28');
});

test('day-end labels', () => {
  assert.equal(dayEndsLabel(0), 'Midnight');
  assert.equal(dayEndsLabel(4), '4am');
});
