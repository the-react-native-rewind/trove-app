/**
 * Calendar meetings as quiet time anchors in the Planner.
 *
 * Meetings still ahead stay in chronological order; ended ones move to the
 * top. Actions keep their own rank, and a stored placement says which meeting
 * an action sits after (`null` = before the first meeting still ahead).
 * Unplaced actions sit there too, so a new line still reads with the day's
 * work.
 */

export type Meeting = {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  allDay?: boolean;
};

/** Action id → meeting id it sits after, or null when it sits before the first meeting. */
export type MeetingPlacement = Record<string, string | null>;

export type DayAnchorItem<TLine extends { id: string } = { id: string }> =
  | { kind: 'line'; key: string; line: TLine }
  | { kind: 'meeting'; key: string; meeting: Meeting; passed: boolean };

export function meetingKey(id: string): string {
  return `meeting:${id}`;
}

export function placementStorageKey(userId: string, day: string): string {
  return `planner.meetings.${userId}.${day}`;
}

export function calendarEnabledKey(userId: string): string {
  return `planner.calendar.enabled.${userId}`;
}

export function calendarPromptKey(userId: string): string {
  return `planner.calendar.prompt.${userId}`;
}

/** Timed events only, earliest first. All-day events stay off the Planner list. */
export function timedMeetings(events: readonly Meeting[]): Meeting[] {
  return events
    .filter((event) => !event.allDay && event.id && event.startAt)
    .slice()
    .sort((a, b) => a.startAt.localeCompare(b.startAt) || a.endAt.localeCompare(b.endAt) || a.id.localeCompare(b.id));
}

export function eventPassed(meeting: Pick<Meeting, 'endAt'>, now: Date): boolean {
  const end = Date.parse(meeting.endAt);
  if (!Number.isFinite(end)) return false;
  return now.getTime() >= end;
}

function clock(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** "10:30" or "10:30–11:00". */
export function meetingTimeLabel(meeting: Pick<Meeting, 'startAt' | 'endAt'>): string {
  const start = clock(meeting.startAt);
  const end = clock(meeting.endAt);
  if (!start) return '';
  if (!end || end === start) return start;
  return `${start}–${end}`;
}

export function meetingRowLabel(meeting: Meeting): string {
  const time = meetingTimeLabel(meeting);
  const title = meeting.title.trim() || 'Busy';
  return time ? `${time} · ${title}` : title;
}

/**
 * Open day lines and meetings in one run. Meetings that have ended move to the
 * top, above every open line: they are done, so they should not sit under
 * work still to do. Meetings still ahead stay chronological. Lines keep the
 * order they arrived in inside each slot; a line placed after a meeting that
 * has since ended joins the slot above the next meeting.
 */
export function interleaveOpenDay<TLine extends { id: string }>(
  openLines: readonly TLine[],
  meetings: readonly Meeting[],
  placement: MeetingPlacement,
  now: Date,
): DayAnchorItem<TLine>[] {
  const timed = timedMeetings(meetings);
  if (timed.length === 0) {
    return openLines.map((line) => ({ kind: 'line', key: line.id, line }));
  }
  const passed = timed.filter((meeting) => eventPassed(meeting, now));
  const ahead = timed.filter((meeting) => !eventPassed(meeting, now));
  const buckets: TLine[][] = Array.from({ length: ahead.length + 1 }, () => []);
  for (const line of openLines) {
    const after = Object.prototype.hasOwnProperty.call(placement, line.id) ? placement[line.id] : null;
    const index = after === null || after === undefined ? -1 : ahead.findIndex((meeting) => meeting.id === after);
    buckets[index + 1]?.push(line);
  }
  const items: DayAnchorItem<TLine>[] = passed.map((meeting) => ({
    kind: 'meeting',
    key: meetingKey(meeting.id),
    meeting,
    passed: true,
  }));
  for (const line of buckets[0] ?? []) items.push({ kind: 'line', key: line.id, line });
  ahead.forEach((meeting, index) => {
    items.push({ kind: 'meeting', key: meetingKey(meeting.id), meeting, passed: false });
    for (const line of buckets[index + 1] ?? []) items.push({ kind: 'line', key: line.id, line });
  });
  return items;
}

/** Read placement back from a dragged day run. */
export function placementFromDayOrder<TLine extends { id: string }>(
  items: readonly DayAnchorItem<TLine>[],
): MeetingPlacement {
  const placement: MeetingPlacement = {};
  let lastMeeting: string | null = null;
  for (const item of items) {
    if (item.kind === 'meeting') lastMeeting = item.meeting.id;
    else placement[item.line.id] = lastMeeting;
  }
  return placement;
}

/**
 * Drop placements for lines that left the day, and forget meetings that are
 * gone (those lines fall back to before the first remaining meeting).
 */
export function reconcilePlacement(
  placement: MeetingPlacement,
  actionIds: readonly string[],
  meetingIds: readonly string[],
): MeetingPlacement {
  const actions = new Set(actionIds);
  const meetings = new Set(meetingIds);
  const next: MeetingPlacement = {};
  for (const [id, after] of Object.entries(placement)) {
    if (!actions.has(id)) continue;
    if (after === null) next[id] = null;
    else if (meetings.has(after)) next[id] = after;
    else next[id] = null;
  }
  return next;
}

export function parsePlacement(raw: string | null | undefined): MeetingPlacement {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const next: MeetingPlacement = {};
    for (const [id, after] of Object.entries(value as Record<string, unknown>)) {
      if (after === null) next[id] = null;
      else if (typeof after === 'string' && after.length > 0) next[id] = after;
    }
    return next;
  } catch {
    return {};
  }
}

/** Lines only, in the order they appear among meetings. */
export function linesInDayOrder<TLine extends { id: string }>(items: readonly DayAnchorItem<TLine>[]): TLine[] {
  return items.flatMap((item) => (item.kind === 'line' ? [item.line] : []));
}
