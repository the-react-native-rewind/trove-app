/**
 * Desktop management views: the board, the people view and stale flags.
 *
 * Phones are where the work gets done, so they keep the plain list. Wide
 * screens are where you run the circle, so they get columns, people and
 * a nudge on work that has quietly stopped moving.
 *
 * Pure functions only, so the rules stay testable away from React.
 */
import { generateKeyBetween } from 'fractional-indexing';

import { dueBand, isDuePressing, normalizeStatus, sortTasksByRank, sortTasksByUrgency } from './board';
import { toDateString } from './format';
import { plainTextFromMarkdown } from './markdown';
import type { TaskStatus, TaskWithRefs } from './types';
import { getWeekStart } from './week';

/** In progress this many days with nothing changing counts as stale. */
export const STALE_DAYS = 5;

/** More than this many things in progress at once reads as overloaded. */
export const OVERLOAD_IN_PROGRESS = 3;

/** How many upcoming actions the people view shows per person. */
export const NEXT_PER_PERSON = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

type ActivityFields = Pick<TaskWithRefs, 'updated_at'> & {
  latest_handoff?: { created_at: string } | null;
};

/**
 * The last time anything visibly happened on a task. Tasks have no
 * "in progress since" column, so this is the newest of the row's
 * updated_at (any edit, status change or reorder) and its latest handoff.
 */
export function lastActivityAt(task: ActivityFields): Date | null {
  const stamps = [task.updated_at, task.latest_handoff?.created_at]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .map((value) => new Date(value).getTime())
    .filter((value) => Number.isFinite(value));
  if (stamps.length === 0) return null;
  return new Date(Math.max(...stamps));
}

/** Whole days since the last activity, or null when there is no timestamp. */
export function daysSinceActivity(task: ActivityFields, now: Date = new Date()): number | null {
  const last = lastActivityAt(task);
  if (!last) return null;
  return Math.max(0, Math.floor((now.getTime() - last.getTime()) / DAY_MS));
}

/**
 * Stale: in progress, and nothing has changed for STALE_DAYS or more.
 * To do and done work is never stale; it is either not started or finished.
 */
export function isStale(
  task: ActivityFields & Pick<TaskWithRefs, 'status'>,
  now: Date = new Date(),
): boolean {
  if (normalizeStatus(task.status) !== 'in_progress') return false;
  const days = daysSinceActivity(task, now);
  return days !== null && days >= STALE_DAYS;
}

/** Short copy for the stale marker, for example "Quiet 6d". */
export function staleLabel(task: ActivityFields, now: Date = new Date()): string {
  const days = daysSinceActivity(task, now) ?? STALE_DAYS;
  return `Quiet ${days}d`;
}

/**
 * A not-started action untouched for this many days is marked "Stale Nd",
 * styled apart from the in-progress "Quiet Nd" marker.
 */
export const UNTOUCHED_DAYS = 30;

type UntouchedFields = ActivityFields &
  Pick<TaskWithRefs, 'status' | 'due_date' | 'created_at'> & {
    next_occurrence_at?: string | null;
  };

/** Whole days since anything touched a not-started action (edit, handoff, or creation). */
export function daysUntouched(task: UntouchedFields, now: Date = new Date()): number | null {
  const stamps = [
    lastActivityAt(task)?.getTime(),
    task.created_at ? new Date(task.created_at).getTime() : NaN,
  ].filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  if (stamps.length === 0) return null;
  return Math.max(0, Math.floor((now.getTime() - Math.max(...stamps)) / DAY_MS));
}

/**
 * Untouched: not started and untouched for UNTOUCHED_DAYS or more. A repeat
 * waiting to come back, or an action dated for later, is meant to wait, so
 * neither counts.
 */
export function isUntouched(task: UntouchedFields, now: Date = new Date()): boolean {
  if (normalizeStatus(task.status) !== 'todo') return false;
  if (task.due_date && task.due_date > toDateString(now)) return false;
  if (task.next_occurrence_at && new Date(task.next_occurrence_at).getTime() > now.getTime()) {
    return false;
  }
  const days = daysUntouched(task, now);
  return days !== null && days >= UNTOUCHED_DAYS;
}

/** Short copy for the not-started stale marker, for example "Stale 42d". */
export function untouchedLabel(task: UntouchedFields, now: Date = new Date()): string {
  return `Stale ${daysUntouched(task, now) ?? UNTOUCHED_DAYS}d`;
}

/**
 * Done this week: finished, and last touched on or after Monday of this
 * local week. There is no completed_at column, so updated_at stands in for
 * when it was ticked (finishing a task writes the row, which bumps it).
 */
export function doneThisWeek(
  task: Pick<TaskWithRefs, 'status' | 'updated_at'>,
  now: Date = new Date(),
): boolean {
  if (normalizeStatus(task.status) !== 'done') return false;
  const weekStart = new Date(`${getWeekStart(now)}T00:00:00`);
  const updated = new Date(task.updated_at);
  return Number.isFinite(updated.getTime()) && updated >= weekStart;
}

export type BoardColumnKey = 'todo' | 'in_progress' | 'done';

export const BOARD_COLUMNS: { key: BoardColumnKey; label: string; status: TaskStatus }[] = [
  { key: 'todo', label: 'Not started', status: 'todo' },
  { key: 'in_progress', label: 'In progress', status: 'in_progress' },
  { key: 'done', label: 'Done this week', status: 'done' },
];

/**
 * The circle board's three columns. Open columns read in the same urgency
 * order as the list; the done column only keeps this week's finishes,
 * newest first, so it stays a short "what got carried" view.
 */
export function boardColumns(
  tasks: TaskWithRefs[],
  now: Date = new Date(),
): Record<BoardColumnKey, TaskWithRefs[]> {
  const todo: TaskWithRefs[] = [];
  const inProgress: TaskWithRefs[] = [];
  const done: TaskWithRefs[] = [];
  for (const task of tasks) {
    const status = normalizeStatus(task.status);
    if (status === 'todo') todo.push(task);
    else if (status === 'in_progress') inProgress.push(task);
    else if (doneThisWeek(task, now)) done.push(task);
  }
  done.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return {
    todo: sortTasksByUrgency(todo, now),
    in_progress: sortTasksByUrgency(inProgress, now),
    done,
  };
}

/**
 * Where each open action sits in the circle's chosen order, as 0..total-1
 * from the top. The board colours a small dot from this, the same heat the
 * importance slider uses. Done work has no place.
 */
export function importancePlaces(tasks: TaskWithRefs[]): {
  places: Record<string, number>;
  total: number;
} {
  const open = sortTasksByRank(tasks.filter((task) => normalizeStatus(task.status) !== 'done'));
  const places: Record<string, number> = {};
  open.forEach((task, index) => {
    places[task.id] = index;
  });
  return { places, total: open.length };
}

export type DeskMember = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  isAgent: boolean;
};

export type PersonLoadState = 'overloaded' | 'stalled' | 'idle' | 'waiting' | 'steady';

export type PersonLoad = {
  /** null for the Unassigned row. */
  member: DeskMember | null;
  inProgress: TaskWithRefs[];
  next: TaskWithRefs[];
  /** Everything open for them: in progress first, then the rest in the usual order. */
  queue: TaskWithRefs[];
  counts: {
    inProgress: number;
    todo: number;
    overdue: number;
    stale: number;
    doneThisWeek: number;
  };
  state: PersonLoadState;
};

export const LOAD_STATE_COPY: Record<PersonLoadState, string> = {
  overloaded: 'Overloaded',
  stalled: 'Stalled',
  idle: 'Idle',
  waiting: 'Nothing started',
  steady: 'On it',
};

/**
 * How someone's plate looks at a glance. Stalled wins over overloaded
 * because stuck work is the thing to unblock first.
 */
export function loadState(counts: PersonLoad['counts']): PersonLoadState {
  if (counts.stale > 0) return 'stalled';
  if (counts.inProgress > OVERLOAD_IN_PROGRESS) return 'overloaded';
  if (counts.inProgress === 0 && counts.todo === 0) return 'idle';
  if (counts.inProgress === 0) return 'waiting';
  return 'steady';
}

function isOverdueOn(task: Pick<TaskWithRefs, 'due_date' | 'status'>, now: Date): boolean {
  if (!task.due_date || normalizeStatus(task.status) === 'done') return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return new Date(`${task.due_date.slice(0, 10)}T00:00:00`) < today;
}

function loadFor(member: DeskMember | null, tasks: TaskWithRefs[], now: Date): PersonLoad {
  const inProgress = sortTasksByUrgency(
    tasks.filter((task) => normalizeStatus(task.status) === 'in_progress'),
    now,
  );
  const todo = sortTasksByUrgency(
    tasks.filter((task) => normalizeStatus(task.status) === 'todo'),
    now,
  );
  const counts = {
    inProgress: inProgress.length,
    todo: todo.length,
    overdue: tasks.filter((task) => isOverdueOn(task, now)).length,
    stale: inProgress.filter((task) => isStale(task, now)).length,
    doneThisWeek: tasks.filter((task) => doneThisWeek(task, now)).length,
  };
  return {
    member,
    inProgress,
    next: todo.slice(0, NEXT_PER_PERSON),
    queue: [...inProgress, ...todo],
    counts,
    state: loadState(counts),
  };
}

/**
 * One row per circle member, people before agents, busiest first inside
 * each group, then an Unassigned row when open work has no owner. A task
 * with two assignees shows on both rows.
 */
export function peopleLoad(
  tasks: TaskWithRefs[],
  members: DeskMember[],
  now: Date = new Date(),
): PersonLoad[] {
  const byPerson = new Map<string, TaskWithRefs[]>();
  const unassigned: TaskWithRefs[] = [];
  for (const task of tasks) {
    if (task.assignees.length === 0) {
      unassigned.push(task);
      continue;
    }
    for (const person of task.assignees) {
      const list = byPerson.get(person.id) ?? [];
      list.push(task);
      byPerson.set(person.id, list);
    }
  }

  const rows = members.map((member) => loadFor(member, byPerson.get(member.userId) ?? [], now));
  rows.sort((a, b) => {
    const agentA = a.member?.isAgent ? 1 : 0;
    const agentB = b.member?.isAgent ? 1 : 0;
    if (agentA !== agentB) return agentA - agentB;
    const openA = a.counts.inProgress + a.counts.todo;
    const openB = b.counts.inProgress + b.counts.todo;
    if (openA !== openB) return openB - openA;
    return (a.member?.name ?? '').localeCompare(b.member?.name ?? '');
  });

  const unassignedLoad = loadFor(null, unassigned, now);
  if (unassignedLoad.counts.inProgress + unassignedLoad.counts.todo > 0) rows.push(unassignedLoad);
  return rows;
}

export type DeskView = 'board' | 'list' | 'people';

export const DESK_VIEWS: { key: DeskView; label: string }[] = [
  { key: 'board', label: 'Board' },
  { key: 'list', label: 'List' },
  { key: 'people', label: 'People' },
];

/** My Actions has no people view: it is already one person's work. */
export const MINE_DESK_VIEWS = DESK_VIEWS.filter((view) => view.key !== 'people');

/** The view a screen can actually show: People falls back to Board on My Actions. */
export function deskViewFor(view: DeskView, isMine: boolean): DeskView {
  return isMine && view === 'people' ? 'board' : view;
}

/** A stored view choice, or the board when nothing valid was saved. */
export function parseDeskView(value: string | null | undefined): DeskView {
  return value === 'list' || value === 'people' || value === 'board' ? value : 'board';
}

export type ChecklistItem = { index: number; line: number; text: string; done: boolean };

const CHECKLIST_LINE = /^(\s*[-*+]\s+\[)([ xX])(\]\s+)(.*)$/;

/** Markdown task-list lines ("- [ ] thing") in notes, which the panel shows as sub-steps. */
export function parseChecklist(markdown: string | null | undefined): ChecklistItem[] {
  if (!markdown) return [];
  const items: ChecklistItem[] = [];
  markdown.split('\n').forEach((raw, line) => {
    const match = CHECKLIST_LINE.exec(raw);
    if (!match) return;
    items.push({ index: items.length, line, text: match[4].trim(), done: match[2] !== ' ' });
  });
  return items;
}

/** Tick or untick one sub-step, leaving every other character of the notes alone. */
export function toggleChecklistItem(markdown: string, index: number): string {
  const item = parseChecklist(markdown)[index];
  if (!item) return markdown;
  const lines = markdown.split('\n');
  lines[item.line] = lines[item.line].replace(
    CHECKLIST_LINE,
    (_all, open: string, mark: string, close: string, rest: string) =>
      `${open}${mark === ' ' ? 'x' : ' '}${close}${rest}`,
  );
  return lines.join('\n');
}

/** Append a new unticked sub-step to the notes. */
export function addChecklistItem(markdown: string | null | undefined, text: string): string {
  const clean = text.trim();
  const base = markdown ?? '';
  if (!clean) return base;
  const line = `- [ ] ${clean}`;
  if (!base.trim()) return line;
  return base.endsWith('\n') ? `${base}${line}` : `${base}\n${line}`;
}

/** "3 Dec", "Today", "Yesterday", or "5d ago" for the panel's activity lines. */
export function formatActivityAge(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days}d ago`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${date.getDate()} ${months[date.getMonth()]}`;
}

/**
 * The notes as markdown with the checklist lines taken out, for the side
 * panel, which shows sub-steps in their own section right below.
 */
export function notesWithoutChecklist(markdown: string | null | undefined): string {
  if (!markdown) return '';
  return markdown
    .split('\n')
    .filter((line) => !CHECKLIST_LINE.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * The note preview on a board card: the words of the notes with the
 * checklist lines left out, since sub-steps live in the side panel.
 */
export function cardNotes(markdown: string | null | undefined): string {
  if (!markdown) return '';
  const prose = markdown
    .split('\n')
    .filter((line) => !CHECKLIST_LINE.test(line))
    .join('\n');
  return plainTextFromMarkdown(prose);
}

export type BoardDrop = {
  /** False when this drop does nothing useful, so the board refuses it. */
  allowed: boolean;
  /** Where the drop line shows in the column without the dragged card, or -1 for none. */
  index: number;
  /** The new shared rank, or null to leave the rank alone. */
  rank: string | null;
};

function isPressing(task: Pick<TaskWithRefs, 'due_date' | 'status'>, now: Date): boolean {
  return isDuePressing(dueBand(task, now));
}

/** How many cards at the top of an open column are there because of their due date. */
export function pressingCount(column: TaskWithRefs[], now: Date = new Date()): number {
  let count = 0;
  while (count < column.length && isPressing(column[count], now)) count += 1;
  return count;
}

function safeKeyBetween(lower: string | null, upper: string | null): string | null {
  try {
    return generateKeyBetween(lower, upper);
  } catch {
    return null;
  }
}

/**
 * A rank that sorts between the nearest same-circle neighbours of slot
 * `index` in the manual part of a column (ranks only order inside a circle,
 * and My Actions mixes circles).
 *
 * Ties are guarded against: the bounds are tightened against every other
 * open rank in the circle (`peerRanks`, which includes cards in the
 * due-date group and the other column, since the phone list mixes them),
 * so the new key never equals an existing one and never leaps over one.
 * Tied neighbours have no key between them, so the card goes just above
 * the tie.
 */
export function rankBetweenNeighbours(
  manual: TaskWithRefs[],
  index: number,
  spaceId: string,
  peerRanks: readonly string[] = [],
): string | null {
  const above = manual
    .slice(0, index)
    .filter((task) => task.space_id === spaceId && task.rank)
    .reverse();
  const below = manual.slice(index).filter((task) => task.space_id === spaceId && task.rank);
  const upperNeighbour = above[0]?.rank ?? null;
  const lowerNeighbour = below[0]?.rank ?? null;
  if (upperNeighbour === null && lowerNeighbour === null) return null;
  const ranks = [
    ...new Set([...peerRanks, ...manual.filter((t) => t.space_id === spaceId).map((t) => t.rank)]),
  ].filter(Boolean);

  if (lowerNeighbour !== null) {
    // Just above the card below, and below the next strictly higher key anywhere.
    const higher = ranks.filter((rank) => rank > lowerNeighbour).sort()[0] ?? null;
    return safeKeyBetween(lowerNeighbour, higher);
  }
  // Dropped at the bottom: just below the card above, above the next lower key anywhere.
  const lower = ranks.filter((rank) => rank < upperNeighbour!).sort().pop() ?? null;
  return safeKeyBetween(lower, upperNeighbour);
}

/**
 * What dropping a card at `rawIndex` in a board column means.
 *
 * Open columns read due-pressing work first (overdue, today, the next few
 * days), then the shared manual order the phone list uses. A drop can only
 * set the manual order, so a drop line aimed into the due-date group snaps
 * to the top of the manual part, and a card that is itself due soon cannot
 * be reordered (its date places it). Done is ordered by finish time, so a
 * drop there only changes status. Only people who can reorder (owners and
 * admins) set a rank; everyone else can still move between columns.
 */
export function planBoardDrop(input: {
  column: TaskWithRefs[];
  dragged: TaskWithRefs;
  rawIndex: number;
  sameColumn: boolean;
  /** False for Done, which keeps finish-time order. */
  ordered: boolean;
  canReorder: boolean;
  /** Every task on the board, so the new rank can avoid ties anywhere in the circle. */
  peers?: TaskWithRefs[];
  now?: Date;
}): BoardDrop {
  const { column, dragged, sameColumn, ordered, canReorder } = input;
  const now = input.now ?? new Date();
  const rest = column.filter((task) => task.id !== dragged.id);
  const moveOnly: BoardDrop = { allowed: !sameColumn, index: -1, rank: null };
  if (!ordered || !canReorder || isPressing(dragged, now)) return moveOnly;

  const pressing = pressingCount(rest, now);
  const index = Math.min(rest.length, Math.max(input.rawIndex, pressing));
  if (sameColumn) {
    const original = column.findIndex((task) => task.id === dragged.id);
    if (original === index) return { allowed: false, index: -1, rank: null };
  }
  const peerRanks = (input.peers ?? [])
    .filter(
      (task) =>
        task.id !== dragged.id &&
        task.space_id === dragged.space_id &&
        normalizeStatus(task.status) !== 'done',
    )
    .map((task) => task.rank);
  const rank = rankBetweenNeighbours(
    rest.slice(pressing),
    index - pressing,
    dragged.space_id,
    peerRanks,
  );
  if (rank === null && sameColumn) return { allowed: false, index: -1, rank: null };
  return { allowed: true, index, rank };
}


/**
 * The assignees after dragging a card from one People column to another.
 * Other assignees stay. Null means the list does not change (same column).
 *
 * Unassigned is `toId` or `fromId` of null: dropping there removes the
 * source person, and dragging from there adds the target person.
 */
export function assigneesAfterPeopleDrop(
  currentIds: readonly string[],
  fromId: string | null,
  toId: string | null,
): string[] | null {
  if (fromId === toId) return null;
  if (toId === null) {
    if (fromId === null) return null;
    return currentIds.filter((id) => id !== fromId);
  }
  if (fromId === null) {
    return currentIds.includes(toId) ? [...currentIds] : [...currentIds, toId];
  }
  const withoutSource = currentIds.filter((id) => id !== fromId);
  // Already on the target: just drop the source, keep everyone else.
  if (withoutSource.includes(toId)) return withoutSource;
  return [...withoutSource, toId];
}

export type PeopleDrop = {
  allowed: boolean;
  /** Drop line in the target queue without the dragged card, or -1. */
  index: number;
  rank: string | null;
  /** New assignee ids, or null to leave them alone. */
  assigneeIds: string[] | null;
};

function sameStatus(task: Pick<TaskWithRefs, 'status'>, status: string): boolean {
  return normalizeStatus(task.status) === status;
}

/** Pointer slot in the mixed queue, mapped onto the dragged card's status group. */
export function peopleGroupIndex(
  queue: TaskWithRefs[],
  draggedId: string,
  rawIndex: number,
  status: string,
): number {
  const rest = queue.filter((task) => task.id !== draggedId);
  return rest.slice(0, Math.max(0, rawIndex)).filter((task) => sameStatus(task, status)).length;
}

/** The drop line's index in the mixed queue, from a slot in the status group. */
export function peopleDropLineIndex(
  queue: TaskWithRefs[],
  draggedId: string,
  status: string,
  groupIndex: number,
): number {
  if (groupIndex < 0) return -1;
  const rest = queue.filter((task) => task.id !== draggedId);
  let seen = 0;
  let afterGroup = rest.length;
  for (let i = 0; i < rest.length; i += 1) {
    if (!sameStatus(rest[i], status)) continue;
    if (seen === groupIndex) return i;
    seen += 1;
    afterGroup = i + 1;
  }
  return afterGroup;
}

/**
 * Dropping a card on a People column: maybe reassign, and maybe set the
 * shared rank using the same due-date / "Your order" rules as the board.
 * In-progress work stays above to-dos in the column; the drop line and
 * rank are planned inside the dragged card's status group so a card cannot
 * jump out of its status.
 */
export function planPeopleDrop(input: {
  queue: TaskWithRefs[];
  dragged: TaskWithRefs;
  rawIndex: number;
  fromId: string | null;
  toId: string | null;
  canWrite: boolean;
  canReorder: boolean;
  peers?: TaskWithRefs[];
  now?: Date;
}): PeopleDrop {
  const now = input.now ?? new Date();
  const assigneeIds = assigneesAfterPeopleDrop(
    input.dragged.assignees.map((person) => person.id),
    input.fromId,
    input.toId,
  );
  const sameColumn = input.fromId === input.toId;
  const status = normalizeStatus(input.dragged.status);
  const group = input.queue.filter((task) => sameStatus(task, status));
  const board = planBoardDrop({
    column: group,
    dragged: input.dragged,
    rawIndex: peopleGroupIndex(input.queue, input.dragged.id, input.rawIndex, status),
    sameColumn,
    ordered: status !== 'done',
    canReorder: input.canReorder,
    peers: input.peers,
    now,
  });
  const index = board.index >= 0 ? peopleDropLineIndex(input.queue, input.dragged.id, status, board.index) : -1;

  if (sameColumn) {
    return { allowed: board.allowed, index, rank: board.rank, assigneeIds: null };
  }
  if (!input.canWrite) return { allowed: false, index: -1, rank: null, assigneeIds: null };
  return { allowed: true, index, rank: board.rank, assigneeIds };
}
