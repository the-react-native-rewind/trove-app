import { lineSection } from './planner'
import { momentumCount, type PlannerSection, type TodayLine } from './today'

export type DayMedalTier = 'bronze' | 'silver' | 'gold'

export type EarnedMedal = 'day' | 'morning' | 'evening'

export type DayMedal = {
  kind: 'day'
  tier: DayMedalTier
}

export type RoutineMedal = {
  kind: 'morning' | 'evening'
}

export type Medal = DayMedal | RoutineMedal

/** Bronze for a light day, silver from four ticks, gold from eight. Clearing always earns one. */
export const DAY_MEDAL_SILVER_AT = 4
export const DAY_MEDAL_GOLD_AT = 8

export function dayMedalTier(completedCount: number): DayMedalTier | null {
  const ticks = Number.isFinite(completedCount) ? Math.floor(completedCount) : 0
  if (ticks <= 0) return null
  if (ticks >= DAY_MEDAL_GOLD_AT) return 'gold'
  if (ticks >= DAY_MEDAL_SILVER_AT) return 'silver'
  return 'bronze'
}

export function dayMedalLabel(tier: DayMedalTier): string {
  if (tier === 'gold') return 'Gold'
  if (tier === 'silver') return 'Silver'
  return 'Bronze'
}

/** Stored lines on this day, ignoring routine previews. */
export function dayLinesForMedals(
  lines: readonly TodayLine[],
  day: string,
): TodayLine[] {
  return lines.filter((line) => line.day === day && !line.virtual)
}

/** Every stored line on the day is ticked, and there is at least one. */
export function dayIsCleared(lines: readonly TodayLine[], day: string): boolean {
  const stored = dayLinesForMedals(lines, day)
  return stored.length > 0 && stored.every((line) => line.checkedAt !== null)
}

/**
 * A Morning or Evening medal needs at least one routine in that section,
 * and every one of those lines ticked.
 */
export function routineSectionComplete(
  lines: readonly TodayLine[],
  day: string,
  section: PlannerSection,
): boolean {
  const items = dayLinesForMedals(lines, day).filter((line) => lineSection(line) === section)
  return items.length >= 1 && items.every((line) => line.checkedAt !== null)
}

export function earnedMedals(lines: readonly TodayLine[], day: string): Medal[] {
  const medals: Medal[] = []
  if (dayIsCleared(lines, day)) {
    const tier = dayMedalTier(momentumCount(lines, day))
    if (tier) medals.push({ kind: 'day', tier })
  }
  if (routineSectionComplete(lines, day, 'morning')) medals.push({ kind: 'morning' })
  if (routineSectionComplete(lines, day, 'evening')) medals.push({ kind: 'evening' })
  return medals
}

export type DaySummary = {
  actionsCompleted: number
  routinesChecked: number
  linesCompleted: number
}

export function daySummary(lines: readonly TodayLine[], day: string): DaySummary {
  const stored = dayLinesForMedals(lines, day)
  let actionsCompleted = 0
  let routinesChecked = 0
  let linesCompleted = 0
  for (const line of stored) {
    if (line.checkedAt === null) continue
    linesCompleted += 1
    if (line.routineId) routinesChecked += 1
    else if (line.taskId) actionsCompleted += 1
  }
  return { actionsCompleted, routinesChecked, linesCompleted }
}

export function medalTitle(medal: Medal): string {
  if (medal.kind === 'day') return `${dayMedalLabel(medal.tier)} day`
  if (medal.kind === 'morning') return 'Morning'
  return 'Evening'
}

export function dayCompleteCopy(tier: DayMedalTier): { title: string; body: string } {
  if (tier === 'gold') {
    return { title: 'A full day', body: 'You cleared the list. That is a solid day’s work.' }
  }
  if (tier === 'silver') {
    return { title: 'Day cleared', body: 'Everything on today’s list is done.' }
  }
  return { title: 'Day cleared', body: 'Today’s list is finished. Rest well.' }
}
