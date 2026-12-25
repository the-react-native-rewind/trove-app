import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  dayIsCleared,
  dayMedalTier,
  daySummary,
  earnedMedals,
  routineSectionComplete,
} from './medals'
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

test('day medal tiers follow how many lines were ticked', () => {
  assert.equal(dayMedalTier(0), null)
  assert.equal(dayMedalTier(1), 'bronze')
  assert.equal(dayMedalTier(3), 'bronze')
  assert.equal(dayMedalTier(4), 'silver')
  assert.equal(dayMedalTier(7), 'silver')
  assert.equal(dayMedalTier(8), 'gold')
  assert.equal(dayMedalTier(12), 'gold')
})

test('clearing the day needs every stored line ticked', () => {
  assert.equal(dayIsCleared([], DAY), false)
  assert.equal(dayIsCleared([line('a')], DAY), false)
  assert.equal(dayIsCleared([line('a', { checkedAt: '2026-12-25T09:00:00.000Z' })], DAY), true)
  assert.equal(
    dayIsCleared(
      [line('a', { checkedAt: '2026-12-25T09:00:00.000Z' }), line('b')],
      DAY,
    ),
    false,
  )
})

test('routine previews do not count toward clearing the day', () => {
  const preview = line('preview', { virtual: true, routineId: 'r1', section: 'morning' })
  assert.equal(dayIsCleared([preview], DAY), false)
  assert.equal(
    dayIsCleared([line('a', { checkedAt: '2026-12-25T09:00:00.000Z' }), preview], DAY),
    true,
  )
})

test('morning medal needs at least one morning routine, all ticked', () => {
  assert.equal(routineSectionComplete([line('note')], DAY, 'morning'), false)
  const open = line('m1', { routineId: 'r1', section: 'morning' })
  const done = line('m1', {
    routineId: 'r1',
    section: 'morning',
    checkedAt: '2026-12-25T08:10:00.000Z',
  })
  assert.equal(routineSectionComplete([open], DAY, 'morning'), false)
  assert.equal(routineSectionComplete([done], DAY, 'morning'), true)
  assert.equal(
    routineSectionComplete(
      [done, line('m2', { routineId: 'r2', section: 'morning' })],
      DAY,
      'morning',
    ),
    false,
  )
})

test('evening medal is independent of morning', () => {
  const morning = line('m1', {
    routineId: 'r1',
    section: 'morning',
    checkedAt: '2026-12-25T08:10:00.000Z',
  })
  const evening = line('e1', { routineId: 'r2', section: 'evening' })
  assert.equal(routineSectionComplete([morning, evening], DAY, 'evening'), false)
  assert.equal(
    routineSectionComplete(
      [morning, { ...evening, checkedAt: '2026-12-25T20:00:00.000Z' }],
      DAY,
      'evening',
    ),
    true,
  )
})

test('earned medals include the day tier plus finished routines', () => {
  const lines = [
    line('m1', {
      routineId: 'r1',
      section: 'morning',
      checkedAt: '2026-12-25T08:10:00.000Z',
    }),
    line('work', { taskId: 't1', checkedAt: '2026-12-25T12:00:00.000Z' }),
    line('e1', {
      routineId: 'r2',
      section: 'evening',
      checkedAt: '2026-12-25T20:00:00.000Z',
    }),
  ]
  assert.deepEqual(earnedMedals(lines, DAY), [
    { kind: 'day', tier: 'bronze' },
    { kind: 'morning' },
    { kind: 'evening' },
  ])
})

test('an unfinished day earns routine medals only', () => {
  const lines = [
    line('m1', {
      routineId: 'r1',
      section: 'morning',
      checkedAt: '2026-12-25T08:10:00.000Z',
    }),
    line('work', { taskId: 't1' }),
  ]
  assert.deepEqual(earnedMedals(lines, DAY), [{ kind: 'morning' }])
})

test('day summary counts actions and routines separately', () => {
  const lines = [
    line('m1', {
      routineId: 'r1',
      section: 'morning',
      checkedAt: '2026-12-25T08:10:00.000Z',
    }),
    line('work', { taskId: 't1', checkedAt: '2026-12-25T12:00:00.000Z' }),
    line('note', { checkedAt: '2026-12-25T12:05:00.000Z' }),
    line('open', { taskId: 't2' }),
  ]
  assert.deepEqual(daySummary(lines, DAY), {
    actionsCompleted: 1,
    routinesChecked: 1,
    linesCompleted: 3,
  })
})
