import { Platform } from 'nitro-ui-core'
import { Calendar, type CalendarAccess, type CalendarEvent } from 'app-calendar'

import type { Meeting } from '@/lib/calendar'

let instance: Calendar | undefined

function calendar(): Calendar | null {
  try {
    instance ??= new Calendar()
    return instance
  } catch {
    return null
  }
}

function asAccess(value: CalendarAccess | string | null | undefined): CalendarAccess {
  if (value === 'authorized' || value === 'denied' || value === 'notDetermined' || value === 'unavailable') {
    return value
  }
  return 'unavailable'
}

/** Current calendar access. Never throws: missing native code is `unavailable`. */
export function calendarAccess(): CalendarAccess {
  if (Platform.OS !== 'ios') return 'unavailable'
  try {
    return asAccess(calendar()?.authorizationStatus())
  } catch {
    return 'unavailable'
  }
}

/** Ask iOS for calendar access. Other platforms resolve `unavailable`. */
export async function requestCalendarAccess(): Promise<CalendarAccess> {
  if (Platform.OS !== 'ios') return 'unavailable'
  try {
    const native = calendar()
    if (!native) return 'unavailable'
    return asAccess(await native.requestAccess())
  } catch {
    return calendarAccess()
  }
}

function asMeeting(event: CalendarEvent): Meeting {
  return {
    id: event.id,
    title: event.title,
    startAt: event.startAt,
    endAt: event.endAt,
    allDay: event.allDay,
  }
}

/** Events on one local day. Empty when calendar access is missing. */
export async function eventsForDay(day: string): Promise<Meeting[]> {
  if (Platform.OS !== 'ios' || calendarAccess() !== 'authorized') return []
  try {
    const native = calendar()
    if (!native) return []
    const events = await native.eventsForDay(day)
    return events.map(asMeeting)
  } catch {
    return []
  }
}
