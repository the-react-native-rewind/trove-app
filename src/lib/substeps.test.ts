import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  allSubstepsDone,
  cleanSubstepInstruction,
  cleanSubstepTitle,
  countsFromSteps,
  hasSubstepDetail,
  patchSubstepList,
  positionAfterMove,
  positionAtEnd,
  sortSubsteps,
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
