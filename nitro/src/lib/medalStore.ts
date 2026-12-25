import { MMKV } from 'nitro-mmkv'

import type { PlannerSection } from '@/lib/today'

let store: MMKV | undefined

function mmkv(): MMKV {
  store ??= new MMKV({ id: 'trove' })
  return store
}

function dayKey(day: string) {
  return `planner.dayCelebrated.${day}`
}

function routineKey(day: string, section: PlannerSection) {
  return `planner.${section}Medal.${day}`
}

export function hasCelebratedDay(day: string): boolean {
  return mmkv().getBoolean(dayKey(day)) === true
}

export function markDayCelebrated(day: string) {
  mmkv().set(dayKey(day), true)
}

export function hasRoutineMedal(day: string, section: PlannerSection): boolean {
  return mmkv().getBoolean(routineKey(day, section)) === true
}

export function markRoutineMedal(day: string, section: PlannerSection) {
  mmkv().set(routineKey(day, section), true)
}
