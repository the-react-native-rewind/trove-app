import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  formatNoteTime,
  notePreview,
  noteTitle,
  sortNotes,
  type Note,
} from './notes';

function note(id: string, patch: Partial<Note> = {}): Note {
  return {
    id,
    spaceId: 'circle-a',
    createdBy: 'user-a',
    title: id,
    body: '',
    pinned: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...patch,
  };
}

test('empty titles read as Untitled note', () => {
  assert.equal(noteTitle(''), 'Untitled note');
  assert.equal(noteTitle('   '), 'Untitled note');
  assert.equal(noteTitle('  Movie list '), 'Movie list');
});

test('preview collapses whitespace', () => {
  assert.equal(notePreview('  Watch\n\nHeat  '), 'Watch Heat');
});

test('pinned notes float to the top, then most recently updated', () => {
  const sorted = sortNotes([
    note('old', { updatedAt: '2026-12-01T00:00:00.000Z' }),
    note('pinned-old', { pinned: true, updatedAt: '2026-12-02T00:00:00.000Z' }),
    note('fresh', { updatedAt: '2026-12-03T00:00:00.000Z' }),
    note('pinned-fresh', { pinned: true, updatedAt: '2026-12-04T00:00:00.000Z' }),
  ]);
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['pinned-fresh', 'pinned-old', 'fresh', 'old'],
  );
});

test('relative timestamps stay short', () => {
  const now = new Date('2026-12-25T12:00:00.000Z');
  assert.equal(formatNoteTime('2026-12-25T11:59:30.000Z', now), 'Just now');
  assert.equal(formatNoteTime('2026-12-25T11:45:00.000Z', now), '15m');
  assert.equal(formatNoteTime('2026-12-25T09:00:00.000Z', now), '3h');
  assert.equal(formatNoteTime('2026-12-24T12:00:00.000Z', now), 'Yesterday');
});
