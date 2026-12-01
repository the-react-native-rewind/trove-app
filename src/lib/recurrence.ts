/**
 * Recurrence rules for tasks. Date-only, no times.
 *
 * The database function public.next_recurrence_date is the source of truth
 * when a task is completed. This module mirrors that arithmetic so the edit
 * screen can show the next date. Keep the two in step:
 * supabase/tests/recurrence.sql and src/lib/recurrence.test.ts cover the
 * same cases.
 *
 * Weekdays are 0 = Sunday … 6 = Saturday (JavaScript getUTCDay / Postgres dow).
 *
 * A repeat with no due date (the usual chore) does not use dates at all:
 * ticking it hides it, and the server brings the next occurrence back, with
 * no due date and the same place in the list, once the gap has passed since
 * it was ticked (N days, N weeks, or N months). See
 * supabase/migrations/0042_repeat_after_completion.sql.
 *
 * A repeat with a due date comes back straight away, on the first date after
 * today that the rule gives, counted from the previous due date:
 * - day: anchor plus N days
 * - month: anchor plus N calendar months, clamped to the last day of the
 *   target month. 31 Jan plus one month is 28 Feb (29 in a leap year). The
 *   following occurrence is calculated from that new date, so it stays on
 *   the 28th.
 * - week: anchor plus N weeks when the weekday matches the anchor, or when
 *   no weekday is set. A different weekday lands on the first matching
 *   weekday after the anchor, then adds N-1 further weeks. Weekly on the
 *   same weekday is +7 days. Weekly on a later weekday in the same week is
 *   that weekday, not a full extra week.
 */

export type RepeatUnit = 'day' | 'week' | 'month';

export type RepeatRule = {
  unit: RepeatUnit | null;
  interval: number;
  /** 0 = Sunday … 6 = Saturday. Only used when unit is week. */
  weekday: number | null;
};

export type RepeatChoice = 'never' | 'daily' | 'weekly' | 'monthly' | 'custom';

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const WEEKDAY_CHOICES: { value: number; short: string; name: string }[] = [
  { value: 1, short: 'Mon', name: 'Monday' },
  { value: 2, short: 'Tue', name: 'Tuesday' },
  { value: 3, short: 'Wed', name: 'Wednesday' },
  { value: 4, short: 'Thu', name: 'Thursday' },
  { value: 5, short: 'Fri', name: 'Friday' },
  { value: 6, short: 'Sat', name: 'Saturday' },
  { value: 0, short: 'Sun', name: 'Sunday' },
];

const MAX_INTERVAL = 99;

export function repeatRuleFromTask(task: {
  repeat_unit?: string | null;
  repeat_interval?: number | null;
  repeat_weekday?: number | null;
}): RepeatRule {
  const unit =
    task.repeat_unit === 'day' || task.repeat_unit === 'week' || task.repeat_unit === 'month'
      ? task.repeat_unit
      : null;
  return {
    unit,
    interval: clampInterval(task.repeat_interval),
    weekday: task.repeat_weekday ?? null,
  };
}

export function taskRepeats(task: { repeat_unit?: string | null }): boolean {
  return repeatRuleFromTask(task).unit !== null;
}

export function repeatChoice(rule: RepeatRule): RepeatChoice {
  if (!rule.unit) return 'never';
  if (rule.interval === 1 && rule.unit === 'day') return 'daily';
  if (rule.interval === 1 && rule.unit === 'week') return 'weekly';
  if (rule.interval === 1 && rule.unit === 'month') return 'monthly';
  return 'custom';
}

/** Weekday of a YYYY-MM-DD date, or today's local weekday when there is no date. */
export function defaultWeekday(dueDate: string | null): number {
  const parts = dueDate ? parseDate(dueDate) : null;
  if (!parts) return new Date().getDay();
  return new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).getUTCDay();
}

export function describeRepeat(rule: RepeatRule): string | null {
  if (!rule.unit) return null;
  const interval = clampInterval(rule.interval);
  if (rule.unit === 'day') {
    return interval === 1 ? 'Repeats daily' : `Repeats every ${interval} days`;
  }
  if (rule.unit === 'week') {
    const day =
      rule.weekday != null && rule.weekday >= 0 && rule.weekday <= 6
        ? WEEKDAY_NAMES[rule.weekday]
        : null;
    if (interval === 1) return day ? `Repeats weekly on ${day}` : 'Repeats weekly';
    return day ? `Repeats every ${interval} weeks on ${day}` : `Repeats every ${interval} weeks`;
  }
  return interval === 1 ? 'Repeats monthly' : `Repeats every ${interval} months`;
}

/**
 * One line for the task screen. `nextLabel` is an already-formatted date
 * ("8 Oct", "Tomorrow"). Without a due date the next one comes back a set
 * time after this one is ticked.
 */
export function repeatScheduleCopy(
  rule: RepeatRule,
  nextLabel: string | null,
  hasDueDate: boolean,
): string | null {
  if (!hasDueDate) {
    const phrase = describeRepeat({ ...rule, weekday: null });
    const gap = describeGap(rule);
    if (!phrase || !gap) return null;
    return `${phrase}. Comes back ${gap} after you tick it.`;
  }
  const phrase = describeRepeat(rule);
  if (!phrase) return null;
  if (!nextLabel) return phrase;
  return `${phrase}. Next is ${nextLabel}.`;
}

/** How long a ticked undated repeat stays away: "a day", "3 days", "a week", "2 months". */
export function describeGap(rule: RepeatRule): string | null {
  if (!rule.unit) return null;
  const interval = clampInterval(rule.interval);
  const word = rule.unit;
  if (interval === 1) return `a ${word}`;
  return `${interval} ${word}s`;
}

/**
 * When a ticked repeat is due back, from the server's next_occurrence_at:
 * "Back later today", "Back tomorrow", "Back in 6 days". Calendar days in the
 * device's time zone. Null when nothing is pending.
 */
export function backInLabel(nextOccurrenceAt: string | null | undefined, now: Date = new Date()): string | null {
  if (!nextOccurrenceAt) return null;
  const at = new Date(nextOccurrenceAt);
  if (Number.isNaN(at.getTime())) return null;
  if (at.getTime() <= now.getTime()) return 'Back any minute';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(at) - startOf(now)) / 86_400_000);
  if (days <= 0) return 'Back later today';
  if (days === 1) return 'Back tomorrow';
  return `Back in ${days} days`;
}

/**
 * The due date a dated repeat comes back with when ticked: the rule's next
 * date after the previous due date, moved past `today` so it is never already
 * late. Mirrors tasks_spawn_next_occurrence.
 */
export function nextOccurrenceDate(dueDate: string, rule: RepeatRule, today: string): string | null {
  let next = nextRecurrenceDate(dueDate, rule);
  for (let steps = 0; next !== null && next <= today && steps < 5000; steps += 1) {
    next = nextRecurrenceDate(next, rule);
  }
  return next;
}

/** Next due date, or null when the rule or anchor is not usable. */
export function nextRecurrenceDate(anchor: string, rule: RepeatRule): string | null {
  if (!rule.unit) return null;
  const parts = parseDate(anchor);
  if (!parts) return null;
  const interval = clampInterval(rule.interval);

  if (rule.unit === 'day') return addDays(parts, interval);
  if (rule.unit === 'month') return addMonths(parts, interval);

  const anchorDow = new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).getUTCDay();
  if (rule.weekday == null || rule.weekday === anchorDow) {
    return addDays(parts, interval * 7);
  }
  const weekday = ((rule.weekday % 7) + 7) % 7;
  const delta = (weekday - anchorDow + 7) % 7;
  return addDays(parts, delta + (interval - 1) * 7);
}

function clampInterval(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 1;
  return Math.min(MAX_INTERVAL, Math.max(1, Math.trunc(value)));
}

function parseDate(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return { y, m, d };
}

function formatDate(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function addDays(parts: { y: number; m: number; d: number }, days: number): string {
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function addMonths(parts: { y: number; m: number; d: number }, months: number): string {
  const total = parts.m - 1 + months;
  const year = parts.y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return formatDate(year, month + 1, Math.min(parts.d, lastDay));
}
