import { compareRank, rankAtTop } from './rank';
import type { PlannerSection, TodayLine } from './today';

/**
 * The Planner is one list for the day, with the routines at its two edges:
 *
 *   Morning routine   (folds to "Morning · 4 of 6" once real work starts)
 *     … routine lines …
 *     Pick today's focus  (always the last step of the morning)
 *   The day           (every other line, ticked first, then drag order)
 *     soft guardrail   (only when the day is over-full)
 *   Evening routine   (folded until the evening)
 *
 * There is no "Today's 3" section and no "rest of the day": a focus pick is a
 * mark on a line in the day (TodayLine.focused), as many as the person likes.
 * Picking lifts a line to the top of the open lines once; after that it is an
 * ordinary line that drags anywhere in the day.
 *
 * A line's section comes from data, never from its tick: routine lines by the
 * routine's section, everything else is the day. This file is pure so it can
 * be tested.
 */

export type PlannerZone = 'morning' | 'day' | 'evening';

export type PlannerRow =
  | {
      kind: 'header';
      key: 'header:morning' | 'header:evening';
      zone: PlannerSection;
      section: PlannerSection;
      done: number;
      total: number;
      folded: boolean;
      /** Morning only: the Pick step is still open, so the folded line nudges it. */
      needsPicks: boolean;
    }
  | { kind: 'ghost'; key: 'ghost:morning'; zone: 'morning' }
  | { kind: 'pickStep'; key: 'step:pick'; zone: 'morning'; picked: number; done: boolean }
  | { kind: 'guardrail'; key: 'guardrail'; zone: 'day'; text: string }
  | { kind: 'line'; key: string; zone: PlannerZone; line: TodayLine };

export type PlannerRowsInput = {
  lines: readonly TodayLine[];
  /** today_day_state.picked_at is set for this day. */
  picked: boolean;
  folded: { morning: boolean; evening: boolean };
  /** Today and Tomorrow show the Pick step. Past days do not. */
  pickable: boolean;
  /** Text for the guardrail row, or null when the day is not over-full. */
  guardrail?: string | null;
  /** Show "Add something to your morning" when there are no morning routines. */
  morningGhost?: boolean;
  /** Keep the Evening header, with its +, even when there are no evening routines. */
  eveningAlways?: boolean;
};

/** Which section a routine line sits in. A routine with no section yet is Morning. */
export function lineSection(line: Pick<TodayLine, 'routineId' | 'section'>): PlannerSection | null {
  if (!line.routineId) return null;
  return line.section === 'evening' ? 'evening' : 'morning';
}

export function lineZone(line: Pick<TodayLine, 'routineId' | 'section'>): PlannerZone {
  return lineSection(line) ?? 'day';
}

function byRank(a: TodayLine, b: TodayLine): number {
  return compareRank(a.rank, b.rank) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

/**
 * The day's own lines: ticked lines lead in tick order, then open lines by
 * rank. The top of the work reads as what you have done. Routines are not part
 * of this run, so a tick never jumps into the morning.
 */
export function dayOrder(lines: readonly TodayLine[]): TodayLine[] {
  const checked = lines.filter((line) => line.checkedAt !== null);
  checked.sort((a, b) => (a.checkedAt as string).localeCompare(b.checkedAt as string) || byRank(a, b));
  const open = lines.filter((line) => line.checkedAt === null).sort(byRank);
  return [...checked, ...open];
}

/** Lines that count as the day's planned work: everything but routines. */
export function plannedLines<T extends Pick<TodayLine, 'routineId' | 'virtual'>>(lines: readonly T[]): T[] {
  return lines.filter((line) => line.routineId === null && !line.virtual);
}

/** The day's focus picks, in the day's own order. */
export function focusedLines(lines: readonly TodayLine[]): TodayLine[] {
  return dayOrder(lines.filter((line) => line.focused && !line.routineId));
}

export type SectionCount = { done: number; total: number };

export function sectionCount(lines: readonly TodayLine[], section: PlannerSection): SectionCount {
  let done = 0;
  let total = 0;
  for (const line of lines) {
    if (lineSection(line) !== section) continue;
    total += 1;
    if (line.checkedAt !== null) done += 1;
  }
  return { done, total };
}

export function buildPlannerRows(input: PlannerRowsInput): PlannerRow[] {
  const morning: TodayLine[] = [];
  const evening: TodayLine[] = [];
  const day: TodayLine[] = [];
  for (const line of input.lines) {
    const zone = lineZone(line);
    if (zone === 'morning') morning.push(line);
    else if (zone === 'evening') evening.push(line);
    else day.push(line);
  }
  morning.sort(byRank);
  evening.sort(byRank);

  const rows: PlannerRow[] = [];
  const pickedCount = day.filter((line) => line.focused).length;
  const pickDone = input.picked || pickedCount > 0;
  const morningCount = sectionCount(input.lines, 'morning');

  const showMorning = morning.length > 0 || (input.pickable && !pickDone) || (input.pickable && Boolean(input.morningGhost));
  if (showMorning) {
    rows.push({
      kind: 'header',
      key: 'header:morning',
      zone: 'morning',
      section: 'morning',
      done: morningCount.done,
      total: morningCount.total,
      folded: input.folded.morning,
      needsPicks: input.pickable && !pickDone,
    });
    if (!input.folded.morning) {
      for (const line of morning) rows.push({ kind: 'line', key: line.id, zone: 'morning', line });
      if (morning.length === 0 && input.morningGhost && input.pickable) {
        rows.push({ kind: 'ghost', key: 'ghost:morning', zone: 'morning' });
      }
      if (input.pickable) {
        rows.push({ kind: 'pickStep', key: 'step:pick', zone: 'morning', picked: pickedCount, done: pickDone });
      }
    }
  }

  for (const line of dayOrder(day)) rows.push({ kind: 'line', key: line.id, zone: 'day', line });
  if (input.guardrail) rows.push({ kind: 'guardrail', key: 'guardrail', zone: 'day', text: input.guardrail });

  if (evening.length > 0 || (input.pickable && input.eveningAlways)) {
    const count = sectionCount(input.lines, 'evening');
    rows.push({
      kind: 'header',
      key: 'header:evening',
      zone: 'evening',
      section: 'evening',
      done: count.done,
      total: count.total,
      folded: input.folded.evening,
      needsPicks: false,
    });
    if (!input.folded.evening) {
      for (const line of evening) rows.push({ kind: 'line', key: line.id, zone: 'evening', line });
    }
  }

  return rows;
}

/** Folded header text: "Morning · 4 of 6". */
export function foldedLabel(section: PlannerSection, count: SectionCount): string {
  const name = section === 'morning' ? 'Morning' : 'Evening';
  return `${name} · ${count.done} of ${count.total}`;
}

// ---------------------------------------------------------------------------
// Folding

export type FoldOverride = 'open' | 'folded' | null | undefined;

export type FoldTrigger = 'auto_tick' | 'auto_focus' | null;

export type FoldState = {
  morning: boolean;
  evening: boolean;
  /** Why Morning folded by itself, when it did. */
  morningTrigger: FoldTrigger;
};

/** Minutes after midnight for "HH:MM" or "HH:MM:SS". Falls back to 18:00. */
export function minutesOfDay(time: string | null | undefined): number {
  const match = /^(\d{1,2}):(\d{2})/.exec(time ?? '');
  if (!match) return 18 * 60;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return 18 * 60;
  return hours * 60 + minutes;
}

/**
 * Whether Morning and Evening are folded on a day.
 *
 * Morning folds by itself once real work has started that day: a ticked
 * non-routine line, or a focus session started. Picking the 3 does not fold it.
 * Evening is folded until the evening starts (device-local time), or until
 * every non-routine line is ticked. Other days are always open (planning or
 * review). A per-device override for the day wins over both rules.
 */
export function foldState(input: {
  now: Date;
  day: string;
  today: string;
  lines: readonly TodayLine[];
  focusStarted: boolean;
  eveningStartsAt: string | null | undefined;
  override?: { morning?: FoldOverride; evening?: FoldOverride };
}): FoldState {
  if (input.day !== input.today) {
    return {
      morning: input.override?.morning === 'folded',
      evening: input.override?.evening === 'folded',
      morningTrigger: null,
    };
  }
  const planned = plannedLines(input.lines);
  const tickedWork = planned.some((line) => line.checkedAt !== null);
  const morningTrigger: FoldTrigger = tickedWork ? 'auto_tick' : input.focusStarted ? 'auto_focus' : null;
  const morningOverride = input.override?.morning;
  const morning = morningOverride ? morningOverride === 'folded' : morningTrigger !== null;

  const nowMinutes = input.now.getHours() * 60 + input.now.getMinutes();
  const eveningStarted = nowMinutes >= minutesOfDay(input.eveningStartsAt);
  const allWorkDone = planned.length > 0 && planned.every((line) => line.checkedAt !== null);
  const eveningOverride = input.override?.evening;
  const evening = eveningOverride ? eveningOverride === 'folded' : !(eveningStarted || allWorkDone);

  return { morning, evening, morningTrigger };
}

/** AsyncStorage key for one section's fold override on one day, on this device. */
export function foldStorageKey(userId: string, day: string, section: PlannerSection): string {
  return `planner.fold.${userId}.${day}.${section}`;
}

// ---------------------------------------------------------------------------
// Existing routines: which section by tick time

/** Hour of day (fractional) in a time zone, DST-safe through Intl. */
export function localHour(iso: string, timeZone: string): number | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return hour + minute / 60;
}

export const SUGGEST_SECTION_MIN_TICKS = 3;
export const EVENING_FROM_HOUR = 15;

/**
 * Morning or Evening for an existing routine, from when it was usually ticked.
 * Needs at least three ticks; the median local tick hour at or after 15:00 is
 * Evening. Returns null when there is not enough history.
 */
export function suggestSection(tickTimesIso: readonly string[], timeZone: string): PlannerSection | null {
  const hours = tickTimesIso
    .map((iso) => localHour(iso, timeZone))
    .filter((hour): hour is number => hour !== null)
    .sort((a, b) => a - b);
  if (hours.length < SUGGEST_SECTION_MIN_TICKS) return null;
  const middle = Math.floor(hours.length / 2);
  const median = hours.length % 2 === 1 ? hours[middle] : (hours[middle - 1] + hours[middle]) / 2;
  return median >= EVENING_FROM_HOUR ? 'evening' : 'morning';
}

/** Repeat sheet default: Morning before 15:00, Evening after. */
export function defaultRepeatSection(now: Date): PlannerSection {
  return now.getHours() >= EVENING_FROM_HOUR ? 'evening' : 'morning';
}

// ---------------------------------------------------------------------------
// Picking

/** Toggle one line in the set of picks. There is no limit. */
export function togglePick(picks: readonly string[], id: string): string[] {
  return picks.includes(id) ? picks.filter((item) => item !== id) : [...picks, id];
}

/**
 * New ranks that lift newly picked lines to the top of the day's open lines,
 * in the order given (the first gets the highest). Lines that were already
 * picked keep their place, so picking one more never reshuffles the others.
 */
export function risingRanks(
  lines: readonly TodayLine[],
  picks: readonly string[],
): Record<string, string> {
  const already = new Set(lines.filter((line) => line.focused).map((line) => line.id));
  const rising = picks.filter((id) => !already.has(id));
  if (rising.length === 0) return {};
  let top: string | null = null;
  for (const line of lines) {
    if (line.routineId || line.checkedAt !== null || rising.includes(line.id)) continue;
    if (top === null || line.rank > top) top = line.rank;
  }
  const ranks: Record<string, string> = {};
  let above = top;
  for (const id of [...rising].reverse()) {
    above = rankAtTop(above);
    ranks[id] = above;
  }
  return ranks;
}

// ---------------------------------------------------------------------------
// Soft guardrail

export type FinishStats = {
  sampleDays: number;
  p25: number | null;
  median: number | null;
  p75: number | null;
};

export const GUARDRAIL_MIN_SAMPLE_DAYS = 7;
export const GUARDRAIL_DEFAULT_THRESHOLD = 5;

export type Guardrail = {
  show: boolean;
  text: string;
  threshold: number;
  personalised: boolean;
};

/**
 * A quiet line when more is planned than the person usually finishes.
 * With at least seven comparable days, the threshold is their 75th percentile
 * of ticked lines; otherwise 5. It never blocks adding.
 */
export function guardrail(planned: number, stats: FinishStats | null | undefined): Guardrail {
  const personal =
    stats && stats.sampleDays >= GUARDRAIL_MIN_SAMPLE_DAYS && stats.p75 !== null && stats.median !== null;
  if (!personal) {
    return {
      show: planned > GUARDRAIL_DEFAULT_THRESHOLD,
      text: `${planned} planned — a focused day is usually 3 to 5`,
      threshold: GUARDRAIL_DEFAULT_THRESHOLD,
      personalised: false,
    };
  }
  const threshold = Math.max(1, Math.ceil(stats.p75 as number));
  const low = Math.round(stats.p25 ?? (stats.median as number));
  const high = Math.round(stats.p75 as number);
  const usual = low === high ? `${Math.round(stats.median as number)}` : `${low}–${high}`;
  return {
    show: planned > threshold,
    text: `${planned} planned — you usually finish about ${usual}`,
    threshold,
    personalised: true,
  };
}

// ---------------------------------------------------------------------------
// Free cap

/** Free Trove caps the lines on a day. Routine lines do not count. */
export function linesTowardCap(lines: readonly Pick<TodayLine, 'routineId' | 'virtual'>[]): number {
  return plannedLines(lines).length;
}
