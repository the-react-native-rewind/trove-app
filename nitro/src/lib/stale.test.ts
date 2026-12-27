import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  daysOpen,
  FULLY_STUCK_DAYS,
  isStuck,
  lastProgressAt,
  mixStops,
  openForLabel,
  STUCK_AFTER_DAYS,
  stuckWarmth,
} from './stale';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-20T12:00:00Z');

function task(daysAgo: number, extra: { progressDaysAgo?: number; due_date?: string | null; status?: string } = {}) {
  return {
    status: extra.status ?? 'todo',
    created_at: new Date(NOW - daysAgo * DAY).toISOString(),
    progress_at: extra.progressDaysAgo === undefined ? null : new Date(NOW - extra.progressDaysAgo * DAY).toISOString(),
    due_date: extra.due_date ?? null,
  };
}

test('the clock runs from the latest progress, or from creation', () => {
  assert.equal(daysOpen(task(20), NOW), 20);
  assert.equal(daysOpen(task(20, { progressDaysAgo: 3 }), NOW), 3);
  assert.equal(lastProgressAt({ created_at: 'nope', progress_at: null }), NaN);
});

test('a finished action has no age', () => {
  assert.equal(daysOpen(task(30, { status: 'done' }), NOW), null);
  assert.equal(isStuck(task(30, { status: 'done' }), NOW), false);
});

test('age reads in days, then weeks, months and years', () => {
  assert.equal(openForLabel(0), null);
  assert.equal(openForLabel(1), 'Open 1 day');
  assert.equal(openForLabel(13), 'Open 13 days');
  assert.equal(openForLabel(21), 'Open 3 weeks');
  assert.equal(openForLabel(95), 'Open 3 months');
  assert.equal(openForLabel(400), 'Open 1 year');
});

test('stuck from the threshold, unless a due date is still ahead', () => {
  assert.equal(isStuck(task(STUCK_AFTER_DAYS - 1), NOW), false);
  assert.equal(isStuck(task(STUCK_AFTER_DAYS), NOW), true);
  assert.equal(isStuck(task(30, { due_date: '2027-01-15' }), NOW), false);
  assert.equal(isStuck(task(30, { due_date: '2026-12-01' }), NOW), true);
  assert.equal(isStuck(task(30, { progressDaysAgo: 2 }), NOW), false);
});

test('warmth starts faint, keeps rising past a month, and caps', () => {
  assert.equal(stuckWarmth(task(3), NOW), 0);
  const first = stuckWarmth(task(STUCK_AFTER_DAYS), NOW);
  const twoWeeks = stuckWarmth(task(14), NOW);
  const month = stuckWarmth(task(30), NOW);
  const twoMonths = stuckWarmth(task(60), NOW);
  assert.ok(first > 0 && first < 0.2);
  assert.ok(first < twoWeeks && twoWeeks < month && month < twoMonths && twoMonths < 1);
  assert.equal(stuckWarmth(task(FULLY_STUCK_DAYS), NOW), 1);
  assert.equal(stuckWarmth(task(400), NOW), 1);
});

test('colours mix evenly between stops', () => {
  assert.equal(mixStops(['#000000', '#FFFFFF'], 0), '#000000');
  assert.equal(mixStops(['#000000', '#FFFFFF'], 1), '#FFFFFF');
  assert.equal(mixStops(['#000000', '#FFFFFF'], 0.5), '#808080');
  assert.equal(mixStops(['#000000', '#FF0000', '#FFFFFF'], 0.5), '#FF0000');
  assert.equal(mixStops(['#000000', '#FF0000', '#FFFFFF'], 0.75), '#FF8080');
  assert.equal(mixStops(['#123456'], 0.4), '#123456');
});
