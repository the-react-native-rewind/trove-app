import { useCallback, useEffect, useState } from 'react'

import {
  calendarEnabledKey,
  calendarPromptKey,
  parsePlacement,
  placementStorageKey,
  reconcilePlacement,
  timedMeetings,
  type Meeting,
  type MeetingPlacement,
} from '@/lib/calendar'
import { calendarAccess, eventsForDay, requestCalendarAccess } from '@/lib/deviceCalendar'
import { googleMeetingsForDay, readGoogleAccounts } from '@/lib/googleCalendar'
import { onAppStateChange } from '@/platform/appState'
import { storage as AsyncStorage } from '@/platform/storage'

/**
 * Calendar meetings (Google, plus this iPhone's if switched on) for one Planner day, plus the person's local
 * placement of actions around those meetings.
 */
export function usePlannerCalendar(userId: string | null, day: string, actionIds: readonly string[]) {
  const [enabled, setEnabled] = useState(false)
  const [promptHidden, setPromptHidden] = useState(true)
  const [access, setAccess] = useState(calendarAccess)
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [placement, setPlacement] = useState<MeetingPlacement>({})
  const [now, setNow] = useState(() => new Date())
  const [googleConnected, setGoogleConnected] = useState(true)

  const refreshAccess = useCallback(() => {
    setAccess(calendarAccess())
  }, [])

  const loadEvents = useCallback(async () => {
    const deviceEvents =
      enabled && calendarAccess() === 'authorized' ? await eventsForDay(day) : []
    const [googleEvents, accounts] = await Promise.all([googleMeetingsForDay(day), readGoogleAccounts()])
    setGoogleConnected(accounts.length > 0)
    setMeetings(timedMeetings([...deviceEvents, ...googleEvents]))
  }, [day, enabled])

  useEffect(() => {
    let alive = true
    if (!userId) return
    void Promise.all([
      AsyncStorage.getItem(calendarEnabledKey(userId)),
      AsyncStorage.getItem(calendarPromptKey(userId)),
      AsyncStorage.getItem(placementStorageKey(userId, day)),
    ])
      .then(([on, prompt, stored]) => {
        if (!alive) return
        setEnabled(on === '1')
        setPromptHidden(prompt === '1')
        setPlacement(parsePlacement(stored))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [userId, day])

  useEffect(() => {
    void loadEvents()
  }, [loadEvents, access])

  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = setInterval(tick, 60_000)
    const stop = onAppStateChange((state) => {
      if (state !== 'active') return
      tick()
      refreshAccess()
      void loadEvents()
    })
    return () => {
      clearInterval(timer)
      stop()
    }
  }, [loadEvents, refreshAccess])

  const meetingIds = meetings.map((meeting) => meeting.id)
  const actionKey = actionIds.join('\n')
  const meetingKey = meetingIds.join('\n')

  useEffect(() => {
    setPlacement((current) => {
      const next = reconcilePlacement(current, actionIds, meetingIds)
      if (JSON.stringify(next) === JSON.stringify(current)) return current
      if (userId) void AsyncStorage.setItem(placementStorageKey(userId, day), JSON.stringify(next)).catch(() => undefined)
      return next
    })
    // actionIds/meetingIds are tracked through the joined keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionKey, meetingKey, userId, day])

  const savePlacement = useCallback(
    (next: MeetingPlacement) => {
      setPlacement(next)
      if (userId) void AsyncStorage.setItem(placementStorageKey(userId, day), JSON.stringify(next)).catch(() => undefined)
    },
    [userId, day],
  )

  const setCalendarEnabled = useCallback(
    async (next: boolean) => {
      if (!userId) return calendarAccess()
      if (!next) {
        setEnabled(false)
        setMeetings([])
        void AsyncStorage.setItem(calendarEnabledKey(userId), '0').catch(() => undefined)
        return calendarAccess()
      }
      const status = await requestCalendarAccess()
      setAccess(status)
      const allowed = status === 'authorized'
      setEnabled(allowed)
      void AsyncStorage.setItem(calendarEnabledKey(userId), allowed ? '1' : '0').catch(() => undefined)
      if (allowed) {
        const [events, googleEvents] = await Promise.all([eventsForDay(day), googleMeetingsForDay(day)])
        setMeetings(timedMeetings([...events, ...googleEvents]))
      } else {
        setMeetings(timedMeetings(await googleMeetingsForDay(day)))
      }
      return status
    },
    [userId, day],
  )

  const hidePrompt = useCallback(() => {
    setPromptHidden(true)
    if (userId) void AsyncStorage.setItem(calendarPromptKey(userId), '1').catch(() => undefined)
  }, [userId])

  /** Until any calendar is connected, Planner offers a way to Settings. */
  const showPrompt = Boolean(userId) && !promptHidden && !enabled && !googleConnected

  return {
    enabled,
    access,
    meetings,
    placement,
    now,
    showPrompt,
    savePlacement,
    setCalendarEnabled,
    hidePrompt,
    refreshAccess,
  }
}
