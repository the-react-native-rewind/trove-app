import { localToday, shiftDay, weekdayIndex } from './today';

export type Weekday = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export const WEEKDAY_ORDER: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const ALL_DAYS: Weekday[] = [...WEEKDAY_ORDER];
const WORK_DAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
const WEEKEND_DAYS: Weekday[] = ['sat', 'sun'];

export type OnboardingRoutine = {
  text: string;
  days: Weekday[];
};

/** What onboarding builds: a morning, the things that matter today, an evening. */
export type OnboardingDay = {
  /** Lines as typed, in order. Days are read out of each with parseHabit. */
  morning: string[];
  evening: string[];
  /** The things that would move the needle: the day's first focus picks. As many as they like. */
  needle: string[];
  /** HH:MM, when the evening routine opens. */
  eveningStartsAt: string;
};

export const EMPTY_DAY: OnboardingDay = { morning: [], evening: [], needle: [], eveningStartsAt: '18:00' };

/** Routine lists stay short; more can be added in the Planner. */
export const ONBOARDING_ROUTINE_MAX = 8;

export const MORNING_CHIPS = [
  'Glass of water',
  'Make the bed',
  'Stretch',
  'Walk outside',
  'Exercise',
  'Meditate',
  'Journal',
  'Read',
];

export const EVENING_CHIPS = [
  'Plan tomorrow',
  'Tidy up for 10 minutes',
  'Screens off',
  'Read',
  'Stretch',
  'Journal',
  'Lay out clothes',
];

/** How many lines came from tapping a chip rather than typing. */
export function chipsUsed(lines: readonly string[], chips: readonly string[]): number {
  const set = new Set(chips.map((chip) => chip.toLowerCase()));
  return lines.filter((line) => set.has(line.toLowerCase())).length;
}

export const ONBOARDING_LINE_MAX = 80;

/** today_routines.days is a 7-bit weekday mask (bit 1<<dow, Sun=0). 127 = daily. */
export function daysToBitmask(days: Weekday[]): number {
  let mask = 0;
  for (const day of days) {
    const index = WEEKDAY_ORDER.indexOf(day);
    if (index >= 0) mask |= 1 << index;
  }
  return mask || 127; // an empty set means "every day" rather than "never"
}

const DAY_LABEL: Record<Weekday, string> = {
  sun: 'Sun',
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
};

/** A short, human cadence for a routine's weekdays. */
export function summariseDays(days: Weekday[]): string {
  const set = new Set(days);
  if (set.size === 0 || set.size === 7) return 'Every day';
  if (WORK_DAYS.every((d) => set.has(d)) && set.size === 5) return 'Weekdays';
  if (WEEKEND_DAYS.every((d) => set.has(d)) && set.size === 2) return 'Weekends';
  return WEEKDAY_ORDER.filter((d) => set.has(d))
    .map((d) => DAY_LABEL[d])
    .join(', ');
}

/** One typed line, tidied: single spaces, a capital to start, no trailing full stop. */
export function cleanLine(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, '').trim();
  if (!text) return '';
  // Leave names that start small on purpose alone: "iPhone", "eBay".
  const startsSmallOnPurpose = /^[a-z][A-Z]/.test(text);
  const capped = startsSmallOnPurpose ? text : text.charAt(0).toUpperCase() + text.slice(1);
  return capped.slice(0, ONBOARDING_LINE_MAX).trim();
}

/** Add a line to a list. Blank lines and repeats (ignoring case) change nothing. */
export function addLine(list: readonly string[], raw: string): string[] {
  const line = cleanLine(raw);
  if (!line) return list as string[];
  const key = line.toLowerCase();
  if (list.some((existing) => existing.toLowerCase() === key)) return list as string[];
  return [...list, line];
}

export function removeLine(list: readonly string[], line: string): string[] {
  return list.filter((existing) => existing !== line);
}

// Weekday words, full and short. Group 1 is always the first three letters.
const DAY_WORD =
  '(mon|tue|wed|thu|fri|sat|sun)(?:days?|sdays?|nesdays?|rsdays?|urdays?|s|rs?)?';
const DAY_JOIN = '(?:\\s*(?:,|&|/|\\+|and)\\s*|\\s+)';
const DAY_LEAD = '(?:\\b(?:on|every|each)\\s+)';

const EVERY_DAY_PHRASE = /\b(?:every\s*day|each\s+day|daily)\b/i;
const EVERY_PART_OF_DAY = /\b(?:every|each)\s+(?:morning|evening|night|afternoon)\b/i;
const WEEKDAYS_PHRASE = /\b(?:(?:on|every|each)\s+)?week\s?days?\b/i;
const WEEKENDS_PHRASE = /\b(?:(?:on|every|each|at)\s+)?(?:the\s+)?weekends?\b/i;
const DAY_LIST = new RegExp(`${DAY_LEAD}?\\b${DAY_WORD}\\b(?:${DAY_JOIN}\\b${DAY_WORD}\\b)*`, 'gi');
const FULL_DAY_NAME = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b/i;

// "3 times a week", "twice a week", "4x per week".
const COUNT_WORD: Record<string, number> = {
  once: 1,
  twice: 2,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
};
const TIMES_A_WEEK =
  /\b(once|twice|(?:[1-7]|one|two|three|four|five|six|seven)\s*(?:x|times?))\s*(?:a|per|each|every|\/)?\s*week\b/i;
const WEEKLY = /\bweekly\b/i;

/**
 * Days for "so many times a week", spread across the week. A guess: the line
 * says how often, not when, and the person sets the real days on the next screen.
 */
const SPREAD: Record<number, Weekday[]> = {
  1: ['mon'],
  2: ['mon', 'thu'],
  3: ['mon', 'wed', 'fri'],
  4: ['mon', 'tue', 'thu', 'fri'],
  5: WORK_DAYS,
  6: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  7: ALL_DAYS,
};

function timesAWeek(phrase: string): number {
  const first = phrase.trim().toLowerCase().match(/^[a-z]+|^[1-7]/)?.[0] ?? '';
  return COUNT_WORD[first] ?? Number(first);
}

function daysIn(phrase: string): Weekday[] {
  const found: Weekday[] = [];
  const each = new RegExp(`\\b${DAY_WORD}\\b`, 'gi');
  for (const match of phrase.matchAll(each)) {
    const day = match[1].toLowerCase() as Weekday;
    if (!found.includes(day)) found.push(day);
  }
  return WEEKDAY_ORDER.filter((day) => found.includes(day));
}

function withoutPhrase(line: string, phrase: string): string {
  const rest = line
    .replace(phrase, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,\-–:]+|[\s,\-–:]+$/g, '')
    .replace(/\s+(?:on|every|each|at)$/i, '');
  return cleanLine(rest);
}

/**
 * Read how often a routine happens out of the line it was typed as. "Yoga Mon
 * Wed Fri" is yoga on those days; "Run on weekdays" is Monday to Friday; "Gym 3
 * times a week" is spread over three days; anything with no days in it is every
 * day. The cadence words come out of the text.
 *
 * A short day word standing alone ("Sit in the sun") is left as text: it only
 * counts as a day when it follows on/every/each or sits beside another day.
 */
export function parseHabit(raw: string): OnboardingRoutine {
  const line = cleanLine(raw);
  if (!line) return { text: '', days: ALL_DAYS };

  const strip = (phrase: string, days: Weekday[]): OnboardingRoutine => {
    const text = withoutPhrase(line, phrase);
    return { text: text || line, days };
  };

  const everyDay = line.match(EVERY_DAY_PHRASE);
  if (everyDay) return strip(everyDay[0], ALL_DAYS);
  // "Every morning" says when as well as how often, so the words stay.
  if (EVERY_PART_OF_DAY.test(line)) return { text: line, days: ALL_DAYS };
  const weekdays = line.match(WEEKDAYS_PHRASE);
  if (weekdays) return strip(weekdays[0], WORK_DAYS);
  const weekends = line.match(WEEKENDS_PHRASE);
  if (weekends) return strip(weekends[0], WEEKEND_DAYS);

  const times = line.match(TIMES_A_WEEK);
  if (times) {
    const days = SPREAD[timesAWeek(times[1])];
    if (days) return strip(times[0], WEEKDAY_ORDER.filter((day) => days.includes(day)));
  }
  // "Weekly review" is a name as much as a cadence, so the word stays.
  if (WEEKLY.test(line)) return { text: line, days: SPREAD[1] };

  for (const match of line.matchAll(DAY_LIST)) {
    const phrase = match[0];
    const days = daysIn(phrase);
    const led = new RegExp(`^${DAY_LEAD}`, 'i').test(phrase);
    if (days.length >= 2 || led || FULL_DAY_NAME.test(phrase)) return strip(phrase, days);
  }
  return { text: line, days: ALL_DAYS };
}

export type DayPlan = {
  morning: OnboardingRoutine[];
  evening: OnboardingRoutine[];
  needle: string[];
  eveningStartsAt: string;
};

function routinesFrom(lines: readonly string[]): OnboardingRoutine[] {
  const seen = new Set<string>();
  const routines: OnboardingRoutine[] = [];
  for (const line of lines) {
    const routine = parseHabit(line);
    const key = routine.text.toLowerCase();
    if (!routine.text || seen.has(key)) continue;
    seen.add(key);
    routines.push(routine);
    if (routines.length >= ONBOARDING_ROUTINE_MAX) break;
  }
  return routines;
}

/** A valid HH:MM between 15:00 and 23:00, or 18:00. */
export function cleanEveningStart(value: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return '18:00';
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  if (!Number.isFinite(minutes) || minutes < 15 * 60 || minutes > 23 * 60) return '18:00';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

/**
 * Turn what was typed into what gets written: routines with their days, in the
 * order they were listed, and the needle actions with repeats dropped.
 */
export function buildDayPlan(day: OnboardingDay): DayPlan {
  const needle: string[] = [];
  for (const line of day.needle) {
    const title = cleanLine(line);
    if (title && !needle.some((item) => item.toLowerCase() === title.toLowerCase())) needle.push(title);
  }
  return {
    morning: routinesFrom(day.morning),
    evening: routinesFrom(day.evening),
    needle,
    eveningStartsAt: cleanEveningStart(day.eveningStartsAt),
  };
}

/** True when there is nothing to create. */
export function isEmptyDay(plan: DayPlan): boolean {
  return plan.morning.length + plan.evening.length + plan.needle.length === 0;
}

/** From this hour, onboarding plans tomorrow: today is nearly over. */
export const PLAN_TOMORROW_FROM_HOUR = 18;

/** The day onboarding plans: today, or tomorrow once the evening has started. */
export function onboardingPlanDay(now = new Date()): { day: string; isTomorrow: boolean } {
  const today = localToday(now);
  const isTomorrow = now.getHours() >= PLAN_TOMORROW_FROM_HOUR;
  return { day: isTomorrow ? shiftDay(today, 1) : today, isTomorrow };
}

/** Whether a routine falls on a given day (YYYY-MM-DD). */
export function routineOnDay(routine: OnboardingRoutine, day: string): boolean {
  if (routine.days.length === 0) return true;
  const index = weekdayIndex(day);
  return index !== null && routine.days.includes(WEEKDAY_ORDER[index]);
}
