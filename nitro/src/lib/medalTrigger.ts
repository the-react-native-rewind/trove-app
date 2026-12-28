import {
  dayCompleteCopy,
  earnedMedals,
  type Medal,
} from './medals'
import type { TodayLine } from './today'

export type MedalWatchState = {
  day: string
  cleared: boolean
  morning: boolean
  evening: boolean
}

export type CelebratedBadges = {
  day: boolean
  morning: boolean
  evening: boolean
}

export type BadgeCelebration = {
  medals: Medal[]
  featured: Medal
}

export type BadgeCopy = {
  eyebrow: string
  title: string
  body: string
  doneLabel: string
}

/** Day first, then Evening, then Morning, when one tick earns more than one. */
export function featuredMedal(medals: readonly Medal[]): Medal | null {
  const day = medals.find((medal) => medal.kind === 'day')
  if (day) return day
  const evening = medals.find((medal) => medal.kind === 'evening')
  if (evening) return evening
  return medals.find((medal) => medal.kind === 'morning') ?? null
}

export function badgeCopy(featured: Medal): BadgeCopy {
  if (featured.kind === 'morning') {
    return {
      eyebrow: 'Morning',
      title: 'Morning done',
      body: 'Your morning routine is finished.',
      doneLabel: 'Continue',
    }
  }
  if (featured.kind === 'evening') {
    return {
      eyebrow: 'Evening',
      title: 'Evening done',
      body: 'Your evening routine is finished.',
      doneLabel: 'Continue',
    }
  }
  const copy = dayCompleteCopy(featured.kind === 'day' ? featured.tier : 'bronze')
  return {
    eyebrow: 'Today',
    title: copy.title,
    body: copy.body,
    doneLabel: 'Done for today',
  }
}

/**
 * Decide whether a Planner tick should open the badge screen.
 * The first look at a day records what is already earned and stays quiet,
 * so a reload does not celebrate again.
 */
export function planBadgeCelebration(
  previous: MedalWatchState | null,
  current: MedalWatchState,
  celebrated: CelebratedBadges,
  lines: readonly TodayLine[],
): BadgeCelebration | null {
  if (previous === null || previous.day !== current.day) return null

  const newlyDay = current.cleared && !previous.cleared && !celebrated.day
  const newlyMorning = current.morning && !previous.morning && !celebrated.morning
  const newlyEvening = current.evening && !previous.evening && !celebrated.evening
  if (!newlyDay && !newlyMorning && !newlyEvening) return null

  const earned = earnedMedals(lines, current.day)
  const newly = earned.filter((medal) => {
    if (medal.kind === 'day') return newlyDay
    if (medal.kind === 'morning') return newlyMorning
    return newlyEvening
  })
  const featured = featuredMedal(newly)
  if (featured === null) return null
  // A cleared day lists every medal earned that day, including ones celebrated earlier.
  const medals = featured.kind === 'day' ? earned : newly
  return { medals, featured }
}
