import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  base64Url,
  dayRangeIso,
  googleEventsToMeetings,
  parseGoogleAccounts,
  reversedGoogleClientId,
  selectedGoogleCalendars,
} from './googleCalendarModel'

test('reversed client ID follows the Google iOS scheme', () => {
  assert.equal(
    reversedGoogleClientId('123-abc.apps.googleusercontent.com'),
    'com.googleusercontent.apps.123-abc',
  )
  assert.equal(reversedGoogleClientId('not-a-client'), null)
})

test('base64url drops padding', () => {
  assert.equal(base64Url(new TextEncoder().encode('hi').buffer), 'aGk')
})

test('stored accounts keep selected calendars and drop broken rows', () => {
  const accounts = parseGoogleAccounts(
    JSON.stringify([
      {
        id: 'a1',
        email: 'luke@example.com',
        refreshToken: 'r',
        accessToken: 't',
        expiresAt: 1,
        calendars: [
          { id: 'primary', summary: 'Luke', primary: true, selected: true },
          { id: 'work', summary: 'Work', selected: false },
        ],
      },
      { email: 'missing-id' },
    ]),
  )
  assert.equal(accounts.length, 1)
  assert.equal(selectedGoogleCalendars(accounts).length, 1)
  assert.equal(selectedGoogleCalendars(accounts)[0]?.calendar.id, 'primary')
})

test('Google events become timed meetings and skip all-day rows', () => {
  const meetings = googleEventsToMeetings('a1', 'primary', [
    {
      id: 'e1',
      summary: 'Standup',
      start: { dateTime: '2026-12-23T09:00:00Z' },
      end: { dateTime: '2026-12-23T09:30:00Z' },
    },
    { id: 'e2', summary: 'Holiday', start: { date: '2026-12-23' }, end: { date: '2026-12-24' } },
    { id: 'e3', status: 'cancelled', start: { dateTime: '2026-12-23T11:00:00Z' } },
  ])
  assert.deepEqual(meetings, [
    {
      id: 'google:a1:primary:e1',
      title: 'Standup',
      startAt: '2026-12-23T09:00:00Z',
      endAt: '2026-12-23T09:30:00Z',
      allDay: false,
    },
  ])
})

test('day range covers one local day', () => {
  const range = dayRangeIso('2026-12-23')
  assert.ok(range)
  assert.equal(new Date(range.timeMin).getDate(), 23)
  assert.equal(new Date(range.timeMax).getDate(), 24)
})
