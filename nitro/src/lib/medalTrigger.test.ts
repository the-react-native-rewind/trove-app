import assert from 'node:assert/strict'
import { test } from 'node:test'

import { badgeCopy, featuredMedal, planBadgeCelebration, type MedalWatchState } from './medalTrigger'
import type { TodayLine } from './today'

const DAY = '2026-12-25'

function line(id: string, patch: Partial<TodayLine> = {}): TodayLine {
  return {
    id,
    day: DAY,
    text: id,
    taskId: null,
    taskTitle: null,
    taskStatus: null,
    spaceId: null,
    spaceName: null,
    spaceColor: null,
    routineId: null,
    repeatDays: null,
    routineActive: false,
    rank: 'a0',
    checkedAt: null,
    createdAt: '2026-12-25T08:00:00.000Z',
    section: null,
    ...patch,
  }
}

function watch(patch: Partial<MedalWatchState> = {}): MedalWatchState {
  return { day: DAY, cleared: false, morning: false, evening: false, ...patch }
}

const noneCelebrated = { day: false, morning: false, evening: false }

test('the first look at a day does not open the badge screen', () => {
  const lines = [
    line('m1', { routineId: 'r1', section: 'morning', checkedAt: '2026-12-25T08:10:00.000Z' }),
  ]
  assert.equal(planBadgeCelebration(null, watch({ morning: true }), noneCelebrated, lines), null)
})

test('finishing Morning opens one badge screen', () => {
  const lines = [
    line('m1', { routineId: 'r1', section: 'morning', checkedAt: '2026-12-25T08:10:00.000Z' }),
    line('work', { taskId: 't1' }),
  ]
  const plan = planBadgeCelebration(watch(), watch({ morning: true }), noneCelebrated, lines)
  assert.deepEqual(plan, { medals: [{ kind: 'morning' }], featured: { kind: 'morning' } })
})

test('finishing Evening opens one badge screen', () => {
  const lines = [
    line('e1', { routineId: 'r2', section: 'evening', checkedAt: '2026-12-25T20:00:00.000Z' }),
    line('work', { taskId: 't1' }),
  ]
  const plan = planBadgeCelebration(watch(), watch({ evening: true }), noneCelebrated, lines)
  assert.deepEqual(plan, { medals: [{ kind: 'evening' }], featured: { kind: 'evening' } })
})

test('clearing the day opens the day badge screen', () => {
  const lines = [line('work', { taskId: 't1', checkedAt: '2026-12-25T12:00:00.000Z' })]
  const plan = planBadgeCelebration(watch(), watch({ cleared: true }), noneCelebrated, lines)
  assert.deepEqual(plan, {
    medals: [{ kind: 'day', tier: 'bronze' }],
    featured: { kind: 'day', tier: 'bronze' },
  })
})

test('one tick that earns Morning and the day shows one screen', () => {
  const lines = [
    line('m1', { routineId: 'r1', section: 'morning', checkedAt: '2026-12-25T08:10:00.000Z' }),
  ]
  const plan = planBadgeCelebration(
    watch(),
    watch({ cleared: true, morning: true }),
    noneCelebrated,
    lines,
  )
  assert.deepEqual(plan?.medals, [{ kind: 'day', tier: 'bronze' }, { kind: 'morning' }])
  assert.deepEqual(plan?.featured, { kind: 'day', tier: 'bronze' })
})

test('clearing the day lists medals earned earlier that day', () => {
  const lines = [
    line('m1', { routineId: 'r1', section: 'morning', checkedAt: '2026-12-25T08:10:00.000Z' }),
    line('work', { taskId: 't1', checkedAt: '2026-12-25T12:00:00.000Z' }),
  ]
  const plan = planBadgeCelebration(
    watch({ morning: true }),
    watch({ morning: true, cleared: true }),
    { ...noneCelebrated, morning: true },
    lines,
  )
  assert.deepEqual(plan?.medals, [{ kind: 'day', tier: 'bronze' }, { kind: 'morning' }])
  assert.deepEqual(plan?.featured, { kind: 'day', tier: 'bronze' })
})

test('finishing Evening after Morning still shows only the Evening badge', () => {
  const lines = [
    line('m1', { routineId: 'r1', section: 'morning', checkedAt: '2026-12-25T08:10:00.000Z' }),
    line('e1', { routineId: 'r2', section: 'evening', checkedAt: '2026-12-25T20:00:00.000Z' }),
    line('work', { taskId: 't1' }),
  ]
  const plan = planBadgeCelebration(
    watch({ morning: true }),
    watch({ morning: true, evening: true }),
    { ...noneCelebrated, morning: true },
    lines,
  )
  assert.deepEqual(plan, { medals: [{ kind: 'evening' }], featured: { kind: 'evening' } })
})

test('a badge already celebrated today does not open again', () => {
  const lines = [
    line('m1', { routineId: 'r1', section: 'morning', checkedAt: '2026-12-25T08:10:00.000Z' }),
    line('work', { taskId: 't1' }),
  ]
  assert.equal(
    planBadgeCelebration(watch(), watch({ morning: true }), { ...noneCelebrated, morning: true }, lines),
    null,
  )
})

test('Morning copy uses Continue, and a cleared day still says Done for today', () => {
  assert.equal(badgeCopy({ kind: 'morning' }).doneLabel, 'Continue')
  assert.equal(badgeCopy({ kind: 'evening' }).doneLabel, 'Continue')
  assert.equal(badgeCopy({ kind: 'day', tier: 'gold' }).doneLabel, 'Done for today')
  assert.equal(badgeCopy({ kind: 'morning' }).title, 'Morning done')
})

test('featured medal prefers the day badge when several arrive together', () => {
  assert.deepEqual(
    featuredMedal([{ kind: 'morning' }, { kind: 'day', tier: 'silver' }, { kind: 'evening' }]),
    { kind: 'day', tier: 'silver' },
  )
})
