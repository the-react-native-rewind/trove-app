import { useCallback, useEffect, useState } from 'react'

import {
  completeGoogleCalendarRedirect,
  disconnectGoogleAccount,
  GOOGLE_CALENDAR_NOT_SUPPORTED,
  googleCalendarSupported,
  onGoogleCalendarRedirect,
  readGoogleAccounts,
  setGoogleCalendarSelected,
  startGoogleCalendarConnect,
  type GoogleCalendarAccount,
} from '@/lib/googleCalendar'

/** Connected Google accounts and the calendars Planner may read. */
export function useGoogleCalendar() {
  const supported = googleCalendarSupported()
  const [accounts, setAccounts] = useState<GoogleCalendarAccount[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!supported) {
      setAccounts([])
      return
    }
    setAccounts(await readGoogleAccounts())
  }, [supported])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    if (!supported) return
    return onGoogleCalendarRedirect((url) => {
      setBusy(true)
      void completeGoogleCalendarRedirect(url)
        .then((next) => {
          if (next) setAccounts(next)
          setError(null)
        })
        .catch((caught: unknown) => {
          setError(caught instanceof Error ? caught.message : 'Google Calendar sign-in failed.')
        })
        .finally(() => setBusy(false))
    })
  }, [supported])

  const connect = useCallback(async () => {
    if (!supported) {
      setError(GOOGLE_CALENDAR_NOT_SUPPORTED)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await startGoogleCalendarConnect()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not open Google sign-in.')
    } finally {
      setBusy(false)
    }
  }, [supported])

  const disconnect = useCallback(async (accountId: string) => {
    setAccounts(await disconnectGoogleAccount(accountId))
  }, [])

  const setSelected = useCallback(async (accountId: string, calendarId: string, selected: boolean) => {
    setAccounts(await setGoogleCalendarSelected(accountId, calendarId, selected))
  }, [])

  return {
    supported,
    accounts,
    busy,
    error,
    connect,
    disconnect,
    setSelected,
    reload,
  }
}
