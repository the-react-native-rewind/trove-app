import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  allSubstepsDone,
  cleanSubstepInstruction,
  cleanSubstepTitle,
  countsFromSteps,
  hasSubstepDetail,
  patchSubstepList,
  plannerSubsteps,
  positionAfterMove,
  positionAtEnd,
  getNextSubstepTitle,
  sortSubsteps,
  substepCardLabel,
  substepMediaPath,
  substepProgressLabel,
} from './substeps';

test('progress label reads N/M steps and hides when there are none', () => {
  assert.equal(substepProgressLabel({ substep_count: 0, substep_done_count: 0 }), null);
  assert.equal(substepProgressLabel({}), null);
  assert.equal(substepProgressLabel({ substep_count: null }), null);
  assert.equal(substepProgressLabel({ substep_count: 6, substep_done_count: 3 }), '3/6 steps');
  assert.equal(substepProgressLabel({ substep_count: 1, substep_done_count: 0 }), '0/1 step');
  // Out-of-range counts are clamped, never "7/6".
  assert.equal(substepProgressLabel({ substep_count: 6, substep_done_count: 7 }), '6/6 steps');
});

test('all done only when there is at least one step', () => {
  assert.equal(allSubstepsDone({ substep_count: 0, substep_done_count: 0 }), false);
  assert.equal(allSubstepsDone({ substep_count: 2, substep_done_count: 1 }), false);
  assert.equal(allSubstepsDone({ substep_count: 2, substep_done_count: 2 }), true);
});

test('steps sort by position, then creation', () => {
  const sorted = sortSubsteps([
    { id: 'c', position: 2, created_at: '2026-12-01T10:00:00Z' },
    { id: 'b', position: 1, created_at: '2026-12-01T10:00:02Z' },
    { id: 'a', position: 1, created_at: '2026-12-01T10:00:01Z' },
  ]);
  assert.deepEqual(sorted.map((s) => s.id), ['a', 'b', 'c']);
});

test('next sub-step title is the first incomplete step in display order', () => {
  assert.equal(getNextSubstepTitle(undefined), null);
  assert.equal(getNextSubstepTitle(null), null);
  assert.equal(getNextSubstepTitle([]), null);
  assert.equal(
    getNextSubstepTitle([
      { title: 'Done already', done: true, position: 1, created_at: '2026-12-01T10:00:00Z' },
      { title: 'Also done', done: true, position: 2, created_at: '2026-12-01T10:00:01Z' },
    ]),
    null,
  );
  assert.equal(
    getNextSubstepTitle([
      { title: '  Call vet in Santa Fe  ', done: false, position: 1, created_at: '2026-12-01T10:00:00Z' },
    ]),
    'Call vet in Santa Fe',
  );
  // Earlier steps that are ticked are skipped; later open steps wait.
  assert.equal(
    getNextSubstepTitle([
      { title: 'Book the flight', done: true, position: 1, created_at: '2026-12-01T10:00:00Z' },
      { title: 'Pack a bag', done: false, position: 2, created_at: '2026-12-01T10:00:01Z' },
      { title: 'Print tickets', done: false, position: 3, created_at: '2026-12-01T10:00:02Z' },
    ]),
    'Pack a bag',
  );
  // Display order is position, then creation — not the array order.
  assert.equal(
    getNextSubstepTitle([
      { title: 'Later step', done: false, position: 2, created_at: '2026-12-01T10:00:00Z' },
      { title: 'First by time', done: false, position: 1, created_at: '2026-12-01T10:00:02Z' },
      { title: 'Tied earlier', done: false, position: 1, created_at: '2026-12-01T10:00:01Z' },
    ]),
    'Tied earlier',
  );
  assert.equal(
    getNextSubstepTitle([{ title: '   ', done: false, position: 1, created_at: '2026-12-01T10:00:00Z' }]),
    null,
  );
});

test('card label adds the next open step beside the count', () => {
  assert.equal(substepCardLabel({ substep_count: 0 }), null);
  assert.equal(
    substepCardLabel({ substep_count: 1, substep_done_count: 0, next_substep_title: 'Call vet' }),
    '0/1 step · Call vet',
  );
  assert.equal(
    substepCardLabel({ substep_count: 2, substep_done_count: 2, next_substep_title: 'Should hide' }),
    '2/2 steps',
  );
  assert.equal(substepCardLabel({ substep_count: 3, substep_done_count: 1 }), '1/3 steps');
});

test('new steps go to the end', () => {
  assert.equal(positionAtEnd([]), 1);
  assert.equal(positionAtEnd([{ position: 3 }, { position: 1.5 }]), 4);
});

test('moving a step changes only its position', () => {
  const steps = [{ position: 1 }, { position: 2 }, { position: 3 }];
  assert.equal(positionAfterMove(steps, 0, -1), null);
  assert.equal(positionAfterMove(steps, 2, 1), null);
  // Middle up to the top.
  assert.equal(positionAfterMove(steps, 1, -1), 0);
  // Top down one: between 2 and 3.
  assert.equal(positionAfterMove(steps, 0, 1), 2.5);
  // Bottom up one: between 1 and 2.
  assert.equal(positionAfterMove(steps, 2, -1), 1.5);
  // Last but one down to the bottom.
  assert.equal(positionAfterMove(steps, 1, 1), 4);

  const tied = [{ position: 1 }, { position: 1 }, { position: 1 }];
  const moved = positionAfterMove(tied, 2, -1);
  assert.ok(moved !== null && moved < 1);
});

test('titles and instructions are trimmed', () => {
  assert.equal(cleanSubstepTitle('  Replace   the salt  '), 'Replace the salt');
  assert.equal(cleanSubstepTitle('   '), null);
  assert.equal(cleanSubstepTitle('x'.repeat(600))?.length, 500);
  assert.equal(cleanSubstepInstruction('  Under the bottom basket\n'), 'Under the bottom basket');
  assert.equal(cleanSubstepInstruction(''), null);
  assert.equal(cleanSubstepInstruction(null), null);
});

test('a step has detail when it has an instruction or media', () => {
  assert.equal(hasSubstepDetail({ instruction: null, media: [] }), false);
  assert.equal(hasSubstepDetail({ instruction: '  ', media: [] }), false);
  assert.equal(hasSubstepDetail({ instruction: 'Unscrew the cap', media: [] }), true);
  assert.equal(
    hasSubstepDetail({
      instruction: null,
      media: [{ id: 'm', substep_id: 's', path: 'p', media_type: 'image', url: null }],
    }),
    true,
  );
});

test('media paths live under the circle, so storage policies apply', () => {
  assert.equal(substepMediaPath('space', 'task', 'file', 'JPG'), 'space/task/substeps/file.jpg');
  assert.equal(substepMediaPath('space', 'task', 'file', '../x'), 'space/task/substeps/file.x');
  assert.equal(substepMediaPath('space', 'task', 'file', ''), 'space/task/substeps/file.jpg');
});

test('optimistic helpers', () => {
  const list: { id: string; done: boolean }[] = [
    { id: 'a', done: false },
    { id: 'b', done: true },
  ];
  const patched = patchSubstepList(list, 'a', { done: true });
  assert.deepEqual(patched, [
    { id: 'a', done: true },
    { id: 'b', done: true },
  ]);
  assert.equal(patchSubstepList<{ id: string; done: boolean }>(undefined, 'a', { done: true }), undefined);
  assert.deepEqual(countsFromSteps(patched ?? []), { substep_count: 2, substep_done_count: 2 });
});

test('planner shows up to five steps, open first, today’s ticks sunk below', () => {
  const at = (position: number, done: boolean, done_at: string | null = null) => ({
    id: `s${position}`,
    position,
    created_at: '2026-12-01T10:00:00Z',
    done,
    done_at,
  });
  const today = '2026-12-20';
  const steps = [
    at(5, false),
    at(1, true, '2026-12-10T12:00:00'),
    at(2, true, '2026-12-20T09:00:00'),
    at(3, true, null),
    at(4, false),
    at(6, false),
    at(7, false),
  ];
  const view = plannerSubsteps(steps, today);
  assert.deepEqual(
    view.shown.map((step) => step.id),
    ['s4', 's5', 's6', 's7', 's2'],
  );
  assert.equal(view.hiddenOpen, 0);
  assert.equal(view.done, 3);
  assert.equal(view.total, 7);
  assert.equal(view.allDone, false);

  const long = plannerSubsteps([1, 2, 3, 4, 5, 6].map((n) => at(n, false)).concat(at(7, true, null)), today);
  assert.deepEqual(
    long.shown.map((step) => step.id),
    ['s1', 's2', 's3', 's4', 's5'],
  );
  assert.equal(long.hiddenOpen, 1);

  const finished = plannerSubsteps([at(1, true, '2026-12-01T09:00:00')], today);
  assert.deepEqual(finished.shown, []);
  assert.equal(finished.allDone, true);
  assert.equal(plannerSubsteps([], today).allDone, false);
});
