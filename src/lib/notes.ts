/**
 * Circle notes: a flat scratchpad inside a circle. Pinned notes float to the
 * top; the rest follow by most recently updated. No folders.
 */

export const NOTE_TITLE_MAX = 200;
export const NOTE_BODY_MAX = 20000;
export const UNTITLED_NOTE = 'Untitled note';

export type Note = {
  id: string;
  spaceId: string;
  createdBy: string | null;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Title shown in the list and editor. Empty titles become "Untitled note". */
export function noteTitle(title: string): string {
  const trimmed = title.trim();
  return trimmed.length > 0 ? trimmed : UNTITLED_NOTE;
}

/** One or two lines of the body, collapsed to a single run of spaces. */
export function notePreview(body: string): string {
  return body.replace(/\s+/g, ' ').trim();
}

/**
 * Pinned notes first, then most recently updated. Ties keep a stable id order
 * so two notes saved in the same second do not swap places on every render.
 */
export function sortNotes(notes: readonly Note[]): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const byUpdated = b.updatedAt.localeCompare(a.updatedAt);
    if (byUpdated !== 0) return byUpdated;
    return a.id.localeCompare(b.id);
  });
}

export function patchNote(notes: readonly Note[], id: string, patch: Partial<Note>): Note[] {
  return notes.map((note) => (note.id === id ? { ...note, ...patch } : note));
}

export function withoutNote(notes: readonly Note[], id: string): Note[] {
  return notes.filter((note) => note.id !== id);
}

/** Relative time for a note row: just now, 5m, 2h, Yesterday, or a date. */
export function formatNoteTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  const deltaMs = now.getTime() - then.getTime();
  if (deltaMs < 60_000) return 'Just now';
  const minutes = Math.round(deltaMs / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const label = `${then.getDate()} ${months[then.getMonth()]}`;
  return then.getFullYear() === now.getFullYear() ? label : `${label} ${then.getFullYear()}`;
}
