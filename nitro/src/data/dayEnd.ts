// When the planner's day turns over, kept on this device. Read before the
// first render so every "today" the app asks for already uses it.

import { useState } from 'react'

import { queryClient } from '@/lib/queryClient'
import { getDayEndsHour, setDayEndsHour } from '@/lib/today'
import { storage } from '@/platform/storage'

const KEY = 'planner.dayEndsHour'

const stored = storage.getItemSync(KEY)
if (stored !== null) setDayEndsHour(Number(stored))

export function useDayEndsHour(): [number, (hour: number) => void] {
  const [hour, setHour] = useState(getDayEndsHour)
  function change(next: number) {
    setDayEndsHour(next)
    setHour(getDayEndsHour())
    void storage.setItem(KEY, String(getDayEndsHour()))
    // Every query keyed by a day may now be asking for the wrong one.
    void queryClient.invalidateQueries()
  }
  return [hour, change]
}
