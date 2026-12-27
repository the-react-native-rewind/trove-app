/**
 * Google Calendar connection for Planner meetings.
 *
 * Each build has its own Google iOS OAuth client (Google Cloud project
 * trove-518322): `.env` holds the one for com.example.trovenitro, and the
 * store profile in eas.json the one for com.rewind.trove. The client's
 * reversed ID is registered as a URL scheme per build configuration
 * (GOOGLE_CALENDAR_URL_SCHEME in the Xcode project), so Google can send the
 * sign-in back. Without a client ID every call reports unsupported and
 * Planner shows no Google meetings.
 */

import { Crypto } from 'app-crypto'

import { env } from '@/env.generated'
import {
  base64Url,
  dayRangeIso,
  googleCalendarRedirectUri,
  utf8Bytes,
  googleEventsToMeetings,
  GOOGLE_CALENDAR_NOT_SUPPORTED,
  GOOGLE_CALENDAR_SCOPE,
  parseGoogleAccounts,
  type GoogleCalendar,
  type GoogleCalendarAccount,
  type GoogleEvent,
} from '@/lib/googleCalendarModel'
import type { Meeting } from '@/lib/calendar'
import { onURL, openURL } from '@/platform/linking'
import { storage } from '@/platform/storage'

export {
  GOOGLE_CALENDAR_NOT_SUPPORTED,
  GOOGLE_CALENDAR_SCOPE,
  type GoogleCalendar,
  type GoogleCalendarAccount,
}

type PendingOAuth = {
  verifier: string
  state: string
}

const ACCOUNTS_KEY = 'planner.google.accounts'
const PENDING_KEY = 'planner.google.oauth'

export function googleCalendarClientId(): string {
  return (env.EXPO_PUBLIC_GOOGLE_CALENDAR_IOS_CLIENT_ID ?? '').trim()
}

/** True only when a Google iOS OAuth client ID is present in the build. */
export function googleCalendarSupported(): boolean {
  return googleCalendarClientId().length > 0
}

function redirectUri(): string | null {
  return googleCalendarRedirectUri(googleCalendarClientId())
}

export async function readGoogleAccounts(): Promise<GoogleCalendarAccount[]> {
  return parseGoogleAccounts(await storage.getItem(ACCOUNTS_KEY))
}

async function writeGoogleAccounts(accounts: GoogleCalendarAccount[]): Promise<void> {
  await storage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

function randomUrlToken(byteLength: number): string {
  return base64Url(Crypto.getRandomBytes(byteLength))
}

function authUrl(clientId: string, redirect: string, challenge: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect,
    response_type: 'code',
    scope: `${GOOGLE_CALENDAR_SCOPE} email`,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent select_account',
    state,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

/**
 * Opens Google sign-in. Resolves when the browser is opened. The redirect is
 * finished later by `completeGoogleCalendarRedirect`.
 */
export async function startGoogleCalendarConnect(): Promise<void> {
  if (!googleCalendarSupported()) {
    throw new Error(GOOGLE_CALENDAR_NOT_SUPPORTED)
  }
  const clientId = googleCalendarClientId()
  const redirect = redirectUri()
  if (!redirect) throw new Error('Google Calendar client ID is not a valid iOS client.')
  const verifier = randomUrlToken(32)
  const state = randomUrlToken(16)
  const challenge = base64Url(Crypto.sha256(utf8Bytes(verifier)))
  const pending: PendingOAuth = { verifier, state }
  await storage.setItem(PENDING_KEY, JSON.stringify(pending))
  await openURL(authUrl(clientId, redirect, challenge, state))
}

function queryFromRedirect(url: string): URLSearchParams | null {
  const redirect = redirectUri()
  if (!redirect) return null
  if (!url.toLowerCase().startsWith(redirect.toLowerCase())) return null
  const cut = url.indexOf('?')
  return new URLSearchParams(cut >= 0 ? url.slice(cut + 1) : '')
}

async function exchangeCode(
  code: string,
  verifier: string,
): Promise<{
  accessToken: string
  refreshToken: string
  expiresAt: number
}> {
  const clientId = googleCalendarClientId()
  const redirect = redirectUri()
  if (!redirect) throw new Error(GOOGLE_CALENDAR_NOT_SUPPORTED)
  const body = new URLSearchParams({
    client_id: clientId,
    code,
    code_verifier: verifier,
    grant_type: 'authorization_code',
    redirect_uri: redirect,
  })
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  const json = (await response.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    error?: string
  }
  if (!response.ok || !json.access_token) {
    throw new Error(json.error || 'Google did not return an access token.')
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? '',
    expiresAt: Date.now() + Math.max(30, json.expires_in ?? 3600) * 1000,
  }
}

async function refreshAccount(account: GoogleCalendarAccount): Promise<GoogleCalendarAccount> {
  if (account.expiresAt > Date.now() + 60_000) return account
  if (!account.refreshToken) throw new Error('Google Calendar needs to be connected again.')
  const body = new URLSearchParams({
    client_id: googleCalendarClientId(),
    refresh_token: account.refreshToken,
    grant_type: 'refresh_token',
  })
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  const json = (await response.json()) as { access_token?: string; expires_in?: number; error?: string }
  if (!response.ok || !json.access_token) {
    throw new Error(json.error || 'Google Calendar needs to be connected again.')
  }
  return {
    ...account,
    accessToken: json.access_token,
    expiresAt: Date.now() + Math.max(30, json.expires_in ?? 3600) * 1000,
  }
}

async function googleGet<T>(account: GoogleCalendarAccount, url: string): Promise<T> {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${account.accessToken}` } })
  if (!response.ok) throw new Error(`Google Calendar request failed (${response.status}).`)
  return (await response.json()) as T
}

async function loadAccountProfile(accessToken: string): Promise<{ id: string; email: string }> {
  const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const json = (await response.json()) as { id?: string; email?: string }
  if (!response.ok || !json.email) throw new Error('Google did not return the account email.')
  return { id: json.id || json.email, email: json.email }
}

async function loadCalendarList(account: GoogleCalendarAccount): Promise<GoogleCalendar[]> {
  const items: GoogleCalendar[] = []
  let pageToken = ''
  do {
    const params = new URLSearchParams({ maxResults: '250' })
    if (pageToken) params.set('pageToken', pageToken)
    const json = await googleGet<{
      items?: { id?: string; summary?: string; primary?: boolean }[]
      nextPageToken?: string
    }>(account, `https://www.googleapis.com/calendar/v3/users/me/calendarList?${params.toString()}`)
    for (const item of json.items ?? []) {
      if (!item.id) continue
      items.push({
        id: item.id,
        summary: (item.summary ?? '').trim() || item.id,
        primary: item.primary === true,
        selected: item.primary === true,
      })
    }
    pageToken = json.nextPageToken ?? ''
  } while (pageToken)
  return items
}

/** Finishes a Google redirect. Returns the updated accounts, or null when the URL is unrelated. */
export async function completeGoogleCalendarRedirect(url: string): Promise<GoogleCalendarAccount[] | null> {
  if (!googleCalendarSupported()) return null
  const params = queryFromRedirect(url)
  if (!params) return null
  const pendingRaw = await storage.getItem(PENDING_KEY)
  await storage.removeItem(PENDING_KEY)
  if (params.get('error')) throw new Error('Google Calendar sign-in was cancelled.')
  const code = params.get('code')
  const state = params.get('state')
  if (!code || !pendingRaw) throw new Error('Google Calendar sign-in did not finish.')
  const pending = JSON.parse(pendingRaw) as PendingOAuth
  if (!pending.verifier || pending.state !== state) throw new Error('Google Calendar sign-in did not match.')
  const tokens = await exchangeCode(code, pending.verifier)
  const profile = await loadAccountProfile(tokens.accessToken)
  const draft: GoogleCalendarAccount = {
    id: profile.id,
    email: profile.email,
    refreshToken: tokens.refreshToken,
    accessToken: tokens.accessToken,
    expiresAt: tokens.expiresAt,
    calendars: [],
  }
  const calendars = await loadCalendarList(draft)
  const accounts = await readGoogleAccounts()
  const previous = accounts.find((account) => account.id === draft.id)
  const nextAccount: GoogleCalendarAccount = {
    ...draft,
    refreshToken: tokens.refreshToken || previous?.refreshToken || '',
    calendars: calendars.map((calendar) => ({
      ...calendar,
      selected: previous?.calendars.find((entry) => entry.id === calendar.id)?.selected ?? calendar.selected,
    })),
  }
  const next = [...accounts.filter((account) => account.id !== draft.id), nextAccount]
  await writeGoogleAccounts(next)
  return next
}

export function onGoogleCalendarRedirect(listener: (url: string) => void): () => void {
  return onURL((url) => {
    if (queryFromRedirect(url)) listener(url)
  })
}

export async function disconnectGoogleAccount(accountId: string): Promise<GoogleCalendarAccount[]> {
  const next = (await readGoogleAccounts()).filter((account) => account.id !== accountId)
  await writeGoogleAccounts(next)
  return next
}

export async function setGoogleCalendarSelected(
  accountId: string,
  calendarId: string,
  selected: boolean,
): Promise<GoogleCalendarAccount[]> {
  const next = (await readGoogleAccounts()).map((account) => {
    if (account.id !== accountId) return account
    return {
      ...account,
      calendars: account.calendars.map((calendar) => (calendar.id === calendarId ? { ...calendar, selected } : calendar)),
    }
  })
  await writeGoogleAccounts(next)
  return next
}

/** Meetings from every selected Google calendar on `day`. Empty while unsupported. */
export async function googleMeetingsForDay(day: string): Promise<Meeting[]> {
  if (!googleCalendarSupported()) return []
  const range = dayRangeIso(day)
  if (!range) return []
  const accounts = await readGoogleAccounts()
  const meetings: Meeting[] = []
  const refreshed: GoogleCalendarAccount[] = []
  for (const account of accounts) {
    let current = account
    try {
      current = await refreshAccount(account)
    } catch {
      refreshed.push(account)
      continue
    }
    refreshed.push(current)
    for (const calendar of current.calendars) {
      if (!calendar.selected) continue
      try {
        const params = new URLSearchParams({
          timeMin: range.timeMin,
          timeMax: range.timeMax,
          singleEvents: 'true',
          orderBy: 'startTime',
          maxResults: '250',
        })
        const json = await googleGet<{ items?: GoogleEvent[] }>(
          current,
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar.id)}/events?${params.toString()}`,
        )
        meetings.push(...googleEventsToMeetings(current.id, calendar.id, json.items ?? []))
      } catch {
        // One calendar failing should not hide the others.
      }
    }
  }
  if (JSON.stringify(refreshed) !== JSON.stringify(accounts)) await writeGoogleAccounts(refreshed)
  return meetings
}
