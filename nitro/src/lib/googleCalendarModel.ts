/**
 * Pure Google Calendar helpers. Kept apart from OAuth and storage so the
 * Planner tests can run without native modules.
 */

import type { Meeting } from '@/lib/calendar'

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'
export const GOOGLE_CALENDAR_NOT_SUPPORTED = 'Not supported'

export type GoogleCalendar = {
  id: string
  summary: string
  primary: boolean
  selected: boolean
}

export type GoogleCalendarAccount = {
  id: string
  email: string
  refreshToken: string
  accessToken: string
  expiresAt: number
  calendars: GoogleCalendar[]
}

export type GoogleEvent = {
  id?: string
  status?: string
  summary?: string
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
}

/** `123-abc.apps.googleusercontent.com` → `com.googleusercontent.apps.123-abc`. */
export function reversedGoogleClientId(clientId: string): string | null {
  const match = /^([A-Za-z0-9._-]+)\.apps\.googleusercontent\.com$/.exec(clientId.trim())
  if (!match?.[1]) return null
  return `com.googleusercontent.apps.${match[1]}`
}

export function googleCalendarRedirectUri(clientId: string): string | null {
  const scheme = reversedGoogleClientId(clientId)
  return scheme ? `${scheme}:/oauth2redirect` : null
}

export function base64Url(bytes: ArrayBuffer): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  const view = new Uint8Array(bytes)
  let out = ''
  for (let i = 0; i < view.length; i += 3) {
    const a = view[i] ?? 0
    const b = view[i + 1]
    const c = view[i + 2]
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0)
    out += alphabet[(triple >> 18) & 63]
    out += alphabet[(triple >> 12) & 63]
    if (b !== undefined) out += alphabet[(triple >> 6) & 63]
    if (c !== undefined) out += alphabet[triple & 63]
  }
  return out
}

export function parseGoogleAccounts(raw: string | null | undefined): GoogleCalendarAccount[] {
  if (!raw) return []
  try {
    const value = JSON.parse(raw) as unknown
    if (!Array.isArray(value)) return []
    return value.flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const row = item as Partial<GoogleCalendarAccount>
      if (typeof row.id !== 'string' || typeof row.email !== 'string') return []
      if (typeof row.refreshToken !== 'string' || typeof row.accessToken !== 'string') return []
      const calendars = Array.isArray(row.calendars)
        ? row.calendars.flatMap((calendar) => {
            if (!calendar || typeof calendar !== 'object') return []
            const entry = calendar as Partial<GoogleCalendar>
            if (typeof entry.id !== 'string') return []
            return [
              {
                id: entry.id,
                summary: typeof entry.summary === 'string' && entry.summary.trim() ? entry.summary : entry.id,
                primary: entry.primary === true,
                selected: entry.selected === true,
              },
            ]
          })
        : []
      return [
        {
          id: row.id,
          email: row.email,
          refreshToken: row.refreshToken,
          accessToken: row.accessToken,
          expiresAt: typeof row.expiresAt === 'number' ? row.expiresAt : 0,
          calendars,
        },
      ]
    })
  } catch {
    return []
  }
}

export function selectedGoogleCalendars(accounts: readonly GoogleCalendarAccount[]): {
  account: GoogleCalendarAccount
  calendar: GoogleCalendar
}[] {
  return accounts.flatMap((account) =>
    account.calendars.filter((calendar) => calendar.selected).map((calendar) => ({ account, calendar })),
  )
}

/** Timed Google events become Planner meetings. All-day events stay off the list. */
export function googleEventsToMeetings(
  accountId: string,
  calendarId: string,
  events: readonly GoogleEvent[],
): Meeting[] {
  return events.flatMap((event) => {
    if (!event.id || event.status === 'cancelled') return []
    const startAt = event.start?.dateTime
    const endAt = event.end?.dateTime ?? startAt
    if (!startAt || !endAt) return []
    const title = (event.summary ?? '').trim()
    return [
      {
        id: `google:${accountId}:${calendarId}:${event.id}`,
        title: title || 'Busy',
        startAt,
        endAt,
        allDay: false,
      },
    ]
  })
}

/** UTF-8 bytes for PKCE, without relying on TextEncoder. */
export function utf8Bytes(text: string): ArrayBuffer {
  const bytes: number[] = []
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00)
        i += 1
      }
    }
    if (code < 0x80) bytes.push(code)
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63))
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
  }
  return Uint8Array.from(bytes).buffer
}

export function dayRangeIso(day: string): { timeMin: string; timeMax: string } | null {
  const parts = day.split('-')
  if (parts.length !== 3) return null
  const year = Number(parts[0])
  const month = Number(parts[1])
  const date = Number(parts[2])
  if (!year || !month || !date) return null
  const start = new Date(year, month - 1, date)
  const end = new Date(year, month - 1, date + 1)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
  return { timeMin: start.toISOString(), timeMax: end.toISOString() }
}
