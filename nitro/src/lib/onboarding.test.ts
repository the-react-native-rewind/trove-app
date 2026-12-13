import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addLine,
  buildDayPlan,
  cleanEveningStart,
  cleanLine,
  daysToBitmask,
  EMPTY_DAY,
  isEmptyDay,
  onboardingPlanDay,
  parseHabit,
  removeLine,
  routineOnDay,
  summariseDays,
} from './onboarding';

const EVERY_DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

test('cleanLine tidies spacing, the first letter and trailing punctuation', () => {
  assert.equal(cleanLine('  email   the accountant. '), 'Email the accountant');
  assert.equal(cleanLine('iPhone backup'), 'iPhone backup');
  assert.equal(cleanLine('   '), '');
  assert.equal(cleanLine('x'.repeat(120)).length, 80);
});

test('addLine ignores blanks and repeats, and removeLine takes one out', () => {
  const one = addLine([], 'fix the shed');
  assert.deepEqual(one, ['Fix the shed']);
  assert.equal(addLine(one, '   '), one);
  assert.equal(addLine(one, 'FIX THE SHED'), one);
  assert.deepEqual(addLine(one, 'book a dentist'), ['Fix the shed', 'Book a dentist']);
  assert.deepEqual(removeLine(['A', 'B'], 'A'), ['B']);
});

test('parseHabit reads no days as every day', () => {
  assert.deepEqual(parseHabit('yoga'), { text: 'Yoga', days: EVERY_DAY });
});

test('parseHabit pulls every-day words out of the text', () => {
  assert.deepEqual(parseHabit('walk the dog every day'), { text: 'Walk the dog', days: EVERY_DAY });
  assert.deepEqual(parseHabit('read daily'), { text: 'Read', days: EVERY_DAY });
  assert.deepEqual(parseHabit('stretch every morning'), {
    text: 'Stretch every morning',
    days: EVERY_DAY,
  });
});

test('parseHabit reads weekdays and weekends', () => {
  assert.deepEqual(parseHabit('run on weekdays'), {
    text: 'Run',
    days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  });
  assert.deepEqual(parseHabit('long walk at the weekend'), { text: 'Long walk', days: ['sat', 'sun'] });
});

test('parseHabit reads named days, short or full', () => {
  assert.deepEqual(parseHabit('yoga mon wed fri'), { text: 'Yoga', days: ['mon', 'wed', 'fri'] });
  assert.deepEqual(parseHabit('Swim on Tuesdays and Thursdays'), { text: 'Swim', days: ['tue', 'thu'] });
  assert.deepEqual(parseHabit('call mum every Sunday'), { text: 'Call mum', days: ['sun'] });
  assert.deepEqual(parseHabit('Saturday football'), { text: 'Football', days: ['sat'] });
});

test('parseHabit spreads "so many times a week" across the week', () => {
  assert.deepEqual(parseHabit('stretch 3 times a week'), { text: 'Stretch', days: ['mon', 'wed', 'fri'] });
  assert.deepEqual(parseHabit('Gym 3x a week'), { text: 'Gym', days: ['mon', 'wed', 'fri'] });
  assert.deepEqual(parseHabit('Meditate three times per week'), {
    text: 'Meditate',
    days: ['mon', 'wed', 'fri'],
  });
  assert.deepEqual(parseHabit('run twice a week'), { text: 'Run', days: ['mon', 'thu'] });
  assert.deepEqual(parseHabit('call mum once a week'), { text: 'Call mum', days: ['mon'] });
  assert.deepEqual(parseHabit('walk 7 times a week'), { text: 'Walk', days: EVERY_DAY });
  assert.deepEqual(parseHabit('Weekly review'), { text: 'Weekly review', days: ['mon'] });
});

test('parseHabit leaves a lone short day word as text', () => {
  assert.deepEqual(parseHabit('sit in the sun'), { text: 'Sit in the sun', days: EVERY_DAY });
  assert.deepEqual(parseHabit('plan the wedding'), { text: 'Plan the wedding', days: EVERY_DAY });
});

test('parseHabit keeps a line that is only a day', () => {
  assert.deepEqual(parseHabit('Mondays'), { text: 'Mondays', days: ['mon'] });
});

test('buildDayPlan reads days out of each routine, in list order', () => {
  const plan = buildDayPlan({
    morning: ['Glass of water', 'Yoga Mon Wed Fri', 'glass of water'],
    evening: ['Plan tomorrow', 'Read on weekdays'],
    needle: ['finish the pitch deck', 'Call the bank'],
    eveningStartsAt: '18:30',
  });
  assert.deepEqual(plan.morning, [
    { text: 'Glass of water', days: EVERY_DAY },
    { text: 'Yoga', days: ['mon', 'wed', 'fri'] },
  ]);
  assert.deepEqual(plan.evening, [
    { text: 'Plan tomorrow', days: EVERY_DAY },
    { text: 'Read', days: ['mon', 'tue', 'wed', 'thu', 'fri'] },
  ]);
  assert.deepEqual(plan.needle, ['Finish the pitch deck', 'Call the bank']);
  assert.equal(plan.eveningStartsAt, '18:30');
});

test('buildDayPlan keeps at most 8 routines and every needle action', () => {
  const many = Array.from({ length: 12 }, (_, i) => `Thing ${i + 1}`);
  const plan = buildDayPlan({ ...EMPTY_DAY, morning: many, needle: many });
  assert.equal(plan.morning.length, 8);
  assert.equal(plan.needle.length, many.length);
});

test('isEmptyDay is true only with nothing to create', () => {
  assert.equal(isEmptyDay(buildDayPlan(EMPTY_DAY)), true);
  assert.equal(isEmptyDay(buildDayPlan({ ...EMPTY_DAY, needle: ['  '] })), true);
  assert.equal(isEmptyDay(buildDayPlan({ ...EMPTY_DAY, evening: ['Read'] })), false);
});

test('cleanEveningStart keeps 15:00 to 23:00 and falls back to 18:00', () => {
  assert.equal(cleanEveningStart('19:30'), '19:30');
  assert.equal(cleanEveningStart('9:00'), '18:00');
  assert.equal(cleanEveningStart('23:30'), '18:00');
  assert.equal(cleanEveningStart('nonsense'), '18:00');
  assert.equal(cleanEveningStart('15:00:00'), '15:00');
});

test('onboardingPlanDay plans tomorrow from the evening', () => {
  assert.deepEqual(onboardingPlanDay(new Date(2026, 10, 16, 9, 0)), {
    day: '2026-11-16',
    isTomorrow: false,
  });
  assert.deepEqual(onboardingPlanDay(new Date(2026, 10, 16, 17, 59)), {
    day: '2026-11-16',
    isTomorrow: false,
  });
  assert.deepEqual(onboardingPlanDay(new Date(2026, 10, 16, 18, 0)), {
    day: '2026-11-17',
    isTomorrow: true,
  });
  assert.deepEqual(onboardingPlanDay(new Date(2026, 10, 30, 22, 0)), {
    day: '2026-12-01',
    isTomorrow: true,
  });
});

test('routineOnDay says whether a routine falls on a day', () => {
  // 2026-11-16 is a Monday.
  assert.equal(routineOnDay({ text: 'Yoga', days: ['mon', 'wed'] }, '2026-11-16'), true);
  assert.equal(routineOnDay({ text: 'Yoga', days: ['tue'] }, '2026-11-16'), false);
  assert.equal(routineOnDay({ text: 'Read', days: [] }, '2026-11-16'), true);
});

test('summariseDays and daysToBitmask still describe a cadence', () => {
  assert.equal(summariseDays([]), 'Every day');
  assert.equal(summariseDays(['mon', 'tue', 'wed', 'thu', 'fri']), 'Weekdays');
  assert.equal(summariseDays(['mon', 'wed']), 'Mon, Wed');
  assert.equal(daysToBitmask([]), 127);
  assert.equal(daysToBitmask(['sun', 'mon']), 3);
});
