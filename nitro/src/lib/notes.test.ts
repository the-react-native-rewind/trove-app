import { describe, expect, test } from 'bun:test'

import { formatNoteTime, notePreview, noteTitle, sortNotes, type Note } from './notes'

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
  }
}

describe('notes', () => {
  test('empty titles read as Untitled note', () => {
    expect(noteTitle('')).toBe('Untitled note')
    expect(noteTitle('   ')).toBe('Untitled note')
    expect(noteTitle('  Movie list ')).toBe('Movie list')
  })

  test('preview collapses whitespace', () => {
    expect(notePreview('  Watch\n\nHeat  ')).toBe('Watch Heat')
  })

  test('pinned notes float to the top, then most recently updated', () => {
    const sorted = sortNotes([
      note('old', { updatedAt: '2026-12-01T00:00:00.000Z' }),
      note('pinned-old', { pinned: true, updatedAt: '2026-12-02T00:00:00.000Z' }),
      note('fresh', { updatedAt: '2026-12-03T00:00:00.000Z' }),
      note('pinned-fresh', { pinned: true, updatedAt: '2026-12-04T00:00:00.000Z' }),
    ])
    expect(sorted.map((item) => item.id)).toEqual(['pinned-fresh', 'pinned-old', 'fresh', 'old'])
  })

  test('relative timestamps stay short', () => {
    const now = new Date('2026-12-25T12:00:00.000Z')
    expect(formatNoteTime('2026-12-25T11:59:30.000Z', now)).toBe('Just now')
    expect(formatNoteTime('2026-12-25T11:45:00.000Z', now)).toBe('15m')
    expect(formatNoteTime('2026-12-25T09:00:00.000Z', now)).toBe('3h')
    expect(formatNoteTime('2026-12-24T12:00:00.000Z', now)).toBe('Yesterday')
  })
})
