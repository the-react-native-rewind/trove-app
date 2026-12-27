import { dayOrder, lineZone } from './planner';
import { todayLineTitle, type TodayLine } from './today';

/**
 * Focus sessions: one timed session on an action, 30 minutes unless the person
 * changed it in Account. One filled circle is one completed session, whatever
 * its length. The server holds started_at and ends_at; clients count down to
 * ends_at, so a session survives backgrounding, an app kill or a switch to
 * another device without any background work.
 */

/** Default length of a session; the person's own is profiles.focus_minutes. */
export const FOCUS_MINUTES = 30;
/** The Account stepper: 15 to 90 minutes in steps of 5. */
export const FOCUS_MINUTES_MIN = 15;
export const FOCUS_MINUTES_MAX = 90;
export const FOCUS_MINUTES_STEP = 5;

/** Clamp a stored length to what the stepper offers. */
export function cleanFocusMinutes(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return FOCUS_MINUTES;
  const stepped = Math.round(value / FOCUS_MINUTES_STEP) * FOCUS_MINUTES_STEP;
  return Math.min(FOCUS_MINUTES_MAX, Math.max(FOCUS_MINUTES_MIN, stepped));
}

/** How long a session was set to run, in whole minutes. */
export function sessionMinutes(startedAt: string, endsAt: string): number {
  const start = Date.parse(startedAt);
  const end = Date.parse(endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return FOCUS_MINUTES;
  return Math.round((end - start) / 60000);
}
export const BREAK_MINUTES = 5;
/** Circles shown in one row before they wrap. */
export const CIRCLES_PER_ROW = 8;
/** On reopen, show the break banner when a session ended this recently. */
export const BREAK_BANNER_RECENT_MS = 10 * 60 * 1000;

export type FocusState = {
  taskId: string;
  todayCount: number;
  totalCount: number;
  runningId: string | null;
  runningStartedAt: string | null;
  runningEndsAt: string | null;
  lastCompletedAt: string | null;
};

export type RunningSession = {
  id: string;
  taskId: string;
  startedAt: string;
  endsAt: string;
};

/** Milliseconds left, never negative. */
export function remainingMs(endsAt: string, now: number): number {
  const end = Date.parse(endsAt);
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, end - now);
}

/** 0 at the start, 1 at the end. */
export function sessionProgress(startedAt: string, endsAt: string, now: number): number {
  const start = Date.parse(startedAt);
  const end = Date.parse(endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 1;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

/** "mm:ss", rounding up so the last second still reads 00:01. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${`${minutes}`.padStart(2, '0')}:${`${seconds}`.padStart(2, '0')}`;
}

export type CircleRow = {
  /** Filled circles to draw (completed sessions today). */
  filled: number;
  /** A session on this action is running now: the next circle shows its ring. */
  running: boolean;
  /** "7 sessions so far" when the lifetime total is more than today's. */
  lifetime: string | null;
};

export function circleRow(state: Pick<FocusState, 'todayCount' | 'totalCount'> | null, running: boolean): CircleRow {
  const today = state?.todayCount ?? 0;
  const total = state?.totalCount ?? 0;
  return {
    filled: today,
    running,
    lifetime: total > today ? `${total} ${total === 1 ? 'session' : 'sessions'} so far` : null,
  };
}

/** Circles wrap after eight; returns the rows of circle counts. */
export function circleLines(count: number): number[] {
  if (count <= 0) return [];
  const rows: number[] = [];
  let left = count;
  while (left > 0) {
    rows.push(Math.min(CIRCLES_PER_ROW, left));
    left -= CIRCLES_PER_ROW;
  }
  return rows;
}

/**
 * Who shows a circle row: a linked action that has been focused on, or is
 * now. Focus starts from the hold menu, so an action never focused on stays a
 * plain line. Quick notes and routines never show one.
 */
export function showsCircles(
  line: TodayLine,
  state: Pick<FocusState, 'todayCount' | 'totalCount' | 'runningId'> | null,
): boolean {
  if (!canFocus(line) || !state) return false;
  return state.todayCount > 0 || state.totalCount > 0 || state.runningId !== null;
}

/** Actions can hold focus time. Quick items and routines cannot. */
export function canFocus(line: Pick<TodayLine, 'taskId' | 'routineId' | 'virtual'>): boolean {
  return Boolean(line.taskId) && !line.routineId && !line.virtual;
}

/**
 * What to do in the break. The first open quick item in the day's order (not a
 * routine); failing that, the first open action. Returns every candidate in
 * that order so "Next" can cycle.
 */
export function breakSuggestions(lines: readonly TodayLine[]): TodayLine[] {
  const rest = dayOrder(
    lines.filter((line) => lineZone(line) === 'day' && line.checkedAt === null),
  );
  const quick = rest.filter((line) => !line.taskId);
  const actions = rest.filter((line) => Boolean(line.taskId));
  return [...quick, ...actions];
}

export function breakSuggestion(lines: readonly TodayLine[], skip = 0): TodayLine | null {
  const all = breakSuggestions(lines);
  if (all.length === 0) return null;
  return all[((skip % all.length) + all.length) % all.length] ?? null;
}

export function breakBannerText(suggestion: TodayLine | null): string {
  if (!suggestion) return `Break for ${BREAK_MINUTES} minutes.`;
  return `Nice — break for ${BREAK_MINUTES} minutes. Quick one? ${todayLineTitle(suggestion)}`;
}

/** The running session, if any, from a focus state list. */
export function runningSession(states: readonly FocusState[]): RunningSession | null {
  for (const state of states) {
    if (state.runningId && state.runningStartedAt && state.runningEndsAt) {
      return {
        id: state.runningId,
        taskId: state.taskId,
        startedAt: state.runningStartedAt,
        endsAt: state.runningEndsAt,
      };
    }
  }
  return null;
}

/** Minutes a stopped session ran, for the abandoned event. */
export function minutesElapsed(startedAt: string, now: number): number {
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.round((now - start) / 60000));
}
