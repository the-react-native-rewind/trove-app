/**
 * How long an open action has gone without progress, and how stuck that
 * makes it look. Progress is a sub-step added or ticked (the server stamps
 * `progress_at`); before any, the clock runs from when the action was made.
 *
 * Past STUCK_AFTER_DAYS the card asks for a next step, and its colour warms
 * a little every day, from the card colour through amber to red, until it
 * stops deepening at FULLY_STUCK_DAYS.
 *
 * Pure helpers, shared by the app and its tests.
 */

export const STUCK_AFTER_DAYS = 7;
export const FULLY_STUCK_DAYS = 90;
/** How warm a card is on the day it becomes stuck, so the change is visible at once. */
const FIRST_WARMTH = 0.12;

const DAY_MS = 24 * 60 * 60 * 1000;

export type StaleFields = {
  status: string;
  created_at: string;
  progress_at?: string | null;
  due_date: string | null;
};

/** When the action last moved forward: its latest progress, or its creation. */
export function lastProgressAt(task: Pick<StaleFields, 'created_at' | 'progress_at'>): number {
  const created = Date.parse(task.created_at);
  const progress = task.progress_at ? Date.parse(task.progress_at) : NaN;
  if (Number.isNaN(progress)) return created;
  return Number.isNaN(created) ? progress : Math.max(created, progress);
}

/** Whole days since the last progress, or null for a finished action. */
export function daysOpen(task: StaleFields, now: number = Date.now()): number | null {
  if (task.status === 'done') return null;
  const since = lastProgressAt(task);
  if (Number.isNaN(since)) return null;
  return Math.max(0, Math.floor((now - since) / DAY_MS));
}

/** "Open 3 days", "Open 2 weeks", "Open 4 months". Null under a day. */
export function openForLabel(days: number | null): string | null {
  if (days === null || days < 1) return null;
  if (days < 14) return `Open ${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 60) return `Open ${Math.floor(days / 7)} weeks`;
  const months = Math.floor(days / 30);
  if (months < 12) return `Open ${months} months`;
  const years = Math.floor(days / 365);
  return `Open ${years} ${years === 1 ? 'year' : 'years'}`;
}

/** A due date still ahead means it is waiting on purpose, not stuck. */
function dueAhead(dueDate: string | null, now: number): boolean {
  if (!dueDate) return false;
  const due = Date.parse(`${dueDate.slice(0, 10)}T23:59:59`);
  return !Number.isNaN(due) && due > now;
}

/** The action has sat past the threshold with no progress and nothing scheduled. */
export function isStuck(task: StaleFields, now: number = Date.now()): boolean {
  const days = daysOpen(task, now);
  return days !== null && days >= STUCK_AFTER_DAYS && !dueAhead(task.due_date, now);
}

/**
 * 0 for an action that is not stuck, then from FIRST_WARMTH on the day it
 * becomes stuck up to 1 at FULLY_STUCK_DAYS. The rise is logarithmic: quick
 * in the first weeks, slower later, so every week still looks a shade warmer.
 */
export function stuckWarmth(task: StaleFields, now: number = Date.now()): number {
  if (!isStuck(task, now)) return 0;
  const days = daysOpen(task, now) ?? 0;
  const span = Math.log(FULLY_STUCK_DAYS / STUCK_AFTER_DAYS);
  const along = Math.min(1, Math.log(Math.max(days, STUCK_AFTER_DAYS) / STUCK_AFTER_DAYS) / span);
  return FIRST_WARMTH + (1 - FIRST_WARMTH) * along;
}

function parseHex(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16)) as [number, number, number];
}

function toHex(rgb: readonly number[]): string {
  return `#${rgb.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/**
 * The colour `amount` (0 to 1) of the way along evenly spaced stops, mixed
 * in RGB. Stops are #RRGGBB.
 */
export function mixStops(stops: readonly string[], amount: number): string {
  if (stops.length === 0) throw new Error('mixStops needs at least one colour');
  if (stops.length === 1) return stops[0];
  const clamped = Math.min(1, Math.max(0, amount));
  const scaled = clamped * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const local = scaled - index;
  const from = parseHex(stops[index]);
  const to = parseHex(stops[index + 1]);
  return toHex(from.map((part, i) => part + (to[i] - part) * local));
}
