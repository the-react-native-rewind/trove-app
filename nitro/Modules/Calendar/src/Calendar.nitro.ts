import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Calendar'

/** Whether this device can read calendar events, and whether the person has allowed it. */
export type CalendarAccess = 'unavailable' | 'notDetermined' | 'denied' | 'authorized'

export interface CalendarEvent {
  /** Stable EventKit identifier for this occurrence. */
  id: string
  title: string
  /** ISO-8601 start. */
  startAt: string
  /** ISO-8601 end. */
  endAt: string
  allDay: boolean
}

/**
 * Read-only access to calendars already on the device (iCloud, Google, work).
 * There is no OAuth: EventKit reads whatever the iPhone already syncs.
 * Other platforms report `unavailable` and return no events.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridCalendar' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridCalendar' } })
export declare class Calendar extends HybridObject {
  public constructor()

  /** Current access, without prompting. */
  authorizationStatus(): CalendarAccess

  /**
   * Asks for full calendar access. Resolves with the status after the prompt,
   * or the current status when a prompt is not possible.
   */
  requestAccess(): Promise<CalendarAccess>

  /**
   * Timed and all-day events that fall on `day` (YYYY-MM-DD) in the device
   * time zone. Empty when access is missing or the day cannot be read.
   */
  eventsForDay(day: string): Promise<CalendarEvent[]>
}
