// Ported from src/app/(onboarding)/{morning-why,morning,evening,needle,your-day}.tsx
// on the planner-best-day branch, with two changes agreed for Trove:
// - The needle step takes as many things as the person likes. They become the
//   day's first focus picks; there is no "three".
// - The day preview is one list: morning, then the day's lines (picks marked
//   with a circle), then evening. No "Today's 3" caption.
//
// Dropped: the in-app browser for sources (they open in the browser), and the
// preview's evening-open check against the clock (the preview always shows
// the evening's lines).

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { ListStep, SourceLink, StepHeading } from '@/features/onboarding/ListStep'
import { OnboardingScaffold } from '@/features/onboarding/OnboardingScaffold'
import { useOnboardingDraft, useStepViewed } from '@/features/onboarding/draft'
import { EveningStartStepper } from '@/features/planner/Stepper'
import { track } from '@/lib/analytics'
import {
  buildDayPlan,
  chipsUsed,
  EVENING_CHIPS,
  MORNING_CHIPS,
  onboardingPlanDay,
  ONBOARDING_ROUTINE_MAX,
  routineOnDay,
} from '@/lib/onboarding'
import { useNav } from '@/nav/navigation'
import { colors, radii, spacing } from '@/theme/tokens'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { Text } from '@/ui/Text'

const FRANKLIN_URL = 'https://en.wikisource.org/wiki/The_Autobiography_of_Benjamin_Franklin/Section_Thirty_Eight'
const LALLY_URL = 'https://onlinelibrary.wiley.com/doi/10.1002/ejsp.674'
const SCULLIN_URL = 'https://pubmed.ncbi.nlm.nih.gov/29058942/'

/** Why mornings: one screen, one tap, no input. */
export function OnboardingMorningWhy() {
  const nav = useNav()
  const draft = useOnboardingDraft()
  useStepViewed('morning_why')

  function next() {
    track('onboarding_step_completed', { step: 'morning_why', items_count: 0, chips_used: 0, skipped: false })
    nav.push('OnboardingMorning')
  }

  return (
    <OnboardingScaffold
      step={2}
      align="top"
      onBack={() => nav.back()}
      footer={
        <View layout={{ gap: spacing.xs }}>
          <Button label="Build my morning" onPress={next} />
          <Pressable
            onPress={() => void draft.finish({ skippedAt: 'morning_why' })}
            disabled={draft.finishing}
            layout={{ alignSelf: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}
          >
            <Text variant="meta" color={colors.inkSoft}>
              Skip setup
            </Text>
          </Pressable>
        </View>
      }
    >
      <Scroll layout={{ flex: 1 }} contentLayout={{ paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.lg }}>
        <Text variant="meta" color={colors.inkSoft}>
          Your best day starts the night before and the hour after you wake.
        </Text>
        <View
          layout={{ padding: spacing.lg, gap: spacing.sm, borderWidth: 1 }}
          style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card }}
        >
          <Text font="Fraunces_600SemiBold" size={22} lineHeight={29}>
            “The Morning Question, What good shall I do this day?”
          </Text>
          <Text color={colors.inkSoft}>
            Benjamin Franklin opened every day with a morning routine and closed it with “What good have I done
            to-day?”
          </Text>
          <SourceLink url={FRANKLIN_URL} />
        </View>
        <StepHeading>Routines you repeat become automatic.</StepHeading>
        <Text lineHeight={24}>
          A morning routine you repeat becomes automatic — on average after about 66 days, and missing a day doesn’t
          undo it (Lally et al., 2010). Then you decide what matters most today before the day decides for you.
        </Text>
        <SourceLink url={LALLY_URL} />
      </Scroll>
    </OnboardingScaffold>
  )
}

/** The ideal morning: Morning routine lines, ending in "Pick today's focus". */
export function OnboardingMorning() {
  const nav = useNav()
  const draft = useOnboardingDraft()
  useStepViewed('morning')
  return (
    <ListStep
      step={3}
      heading="What does your ideal morning look like?"
      sub="Add the things you’d do on a really good morning, in order. Small is fine."
      example="Glass of water"
      chips={MORNING_CHIPS}
      lines={draft.day.morning}
      onLines={(next) => draft.setDay((day) => ({ ...day, morning: next }))}
      max={ONBOARDING_ROUTINE_MAX}
      fullNote="Keep it short — you can add more later."
      showDays
      fixedLast={{ title: 'Pick today’s focus', caption: 'Trove adds this as the last step.' }}
      busy={draft.finishing}
      onBack={() => nav.back()}
      onContinue={(next) => {
        track('onboarding_step_completed', {
          step: 'morning',
          items_count: next.length,
          chips_used: chipsUsed(next, MORNING_CHIPS),
          skipped: next.length === 0,
        })
        nav.push('OnboardingEvening')
      }}
      onSkip={() => void draft.finish({ skippedAt: 'morning' })}
    />
  )
}

/** The evening: Evening routine lines, and when the evening starts. */
export function OnboardingEvening() {
  const nav = useNav()
  const draft = useOnboardingDraft()
  useStepViewed('evening')
  return (
    <ListStep
      step={4}
      heading="And how do you want to end the day?"
      sub="An evening routine helps you switch off. People who wrote a specific to-do list for tomorrow at bedtime fell asleep faster (Scullin et al., 2018)."
      sourceUrl={SCULLIN_URL}
      example="Screens off"
      chips={EVENING_CHIPS}
      lines={draft.day.evening}
      onLines={(next) => draft.setDay((day) => ({ ...day, evening: next }))}
      max={ONBOARDING_ROUTINE_MAX}
      fullNote="Keep it short — you can add more later."
      showDays
      extra={
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Text variant="bodyMedium" layout={{ flex: 1 }}>
            Evening starts at
          </Text>
          <EveningStartStepper
            value={draft.day.eveningStartsAt}
            onChange={(next) => draft.setDay((day) => ({ ...day, eveningStartsAt: next }))}
          />
        </View>
      }
      busy={draft.finishing}
      onBack={() => nav.back()}
      onContinue={(next) => {
        track('onboarding_step_completed', {
          step: 'evening',
          items_count: next.length,
          chips_used: chipsUsed(next, EVENING_CHIPS),
          skipped: next.length === 0,
        })
        nav.push('OnboardingNeedle')
      }}
      onSkip={() => void draft.finish({ skippedAt: 'evening' })}
    />
  )
}

function HollowCircle({ size = 14 }: { size?: number }) {
  return (
    <View
      layout={{ width: size, height: size, borderWidth: 1.5 }}
      style={{ borderColor: colors.brand, cornerRadius: size / 2 }}
    />
  )
}

/** What would move the needle: the day's first focus picks, as many as they like. */
export function OnboardingNeedle() {
  const nav = useNav()
  const draft = useOnboardingDraft()
  useStepViewed('needle')
  return (
    <ListStep
      step={5}
      heading="What would move the needle right now?"
      sub="The things that would make a real difference to what you’re working towards. Two, five, whatever today needs. They’ll be your first focus picks."
      example="Finish the pitch deck"
      lines={draft.day.needle}
      onLines={(next) => draft.setDay((day) => ({ ...day, needle: next }))}
      extra={
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View layout={{ flexDirection: 'row', gap: 6 }}>
            <HollowCircle />
            <HollowCircle />
            <HollowCircle />
          </View>
          <Text variant="meta" color={colors.inkSoft} layout={{ flex: 1 }}>
            Each one gets focus circles: one circle is one focus session, 30 minutes unless you change it in Account.
          </Text>
        </View>
      }
      busy={draft.finishing}
      onBack={() => nav.back()}
      onContinue={(next) => {
        track('onboarding_step_completed', {
          step: 'needle',
          items_count: next.length,
          chips_used: 0,
          skipped: next.length === 0,
        })
        nav.push('OnboardingYourDay')
      }}
      onSkip={() => void draft.finish({ skippedAt: 'needle' })}
    />
  )
}

function PreviewLine({ title, focused }: { title: string; focused?: boolean }) {
  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm + 2,
      }}
    >
      {focused ? (
        <View
          layout={{ position: 'absolute', left: 0, top: spacing.sm, bottom: spacing.sm, width: 3 }}
          style={{ background: colors.brand, cornerRadius: 2 }}
        />
      ) : null}
      <Icon name="square-outline" size={22} color={colors.inkFaint} />
      <View layout={{ flex: 1, gap: spacing.xs }}>
        <Text numberOfLines={2}>{title}</Text>
        {focused ? <HollowCircle size={12} /> : null}
      </View>
    </View>
  )
}

function PreviewHeader({ label }: { label: string }) {
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs }}>
      <Text variant="meta" color={colors.inkSoft}>
        {label}
      </Text>
    </View>
  )
}

/** The built day, drawn in the Planner's own shape, then into it. */
export function OnboardingYourDay() {
  const nav = useNav()
  const draft = useOnboardingDraft()
  useStepViewed('your_day')
  const [{ day, isTomorrow }] = useState(() => onboardingPlanDay())
  const plan = buildDayPlan(draft.day)
  const morning = plan.morning.filter((routine) => routineOnDay(routine, day))
  const evening = plan.evening.filter((routine) => routineOnDay(routine, day))

  function start() {
    track('onboarding_step_completed', {
      step: 'your_day',
      items_count: morning.length + evening.length + plan.needle.length,
      chips_used: 0,
      skipped: false,
    })
    void draft.finish({})
  }

  return (
    <OnboardingScaffold
      step={6}
      align="top"
      onBack={() => nav.back()}
      footer={
        <View layout={{ gap: spacing.xs }}>
          <Button label={isTomorrow ? 'Plan tomorrow' : 'Start my day'} onPress={start} loading={draft.finishing} />
          <Button label="Change something" variant="ghost" onPress={() => nav.back()} disabled={draft.finishing} />
        </View>
      }
    >
      <Scroll layout={{ flex: 1 }} contentLayout={{ paddingTop: spacing.sm, paddingBottom: spacing.lg }}>
        <StepHeading>{isTomorrow ? 'Here’s tomorrow' : 'Here’s your day'}</StepHeading>
        <Text color={colors.inkSoft} layout={{ marginTop: spacing.sm }}>
          One list for the day. Tick things off as you go; Trove folds your morning away once you start work.
        </Text>

        <View
          layout={{ marginTop: spacing.xl, paddingVertical: spacing.sm, borderWidth: 1 }}
          style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: 16 }}
        >
          <PreviewHeader label="Morning" />
          {morning.map((routine) => (
            <PreviewLine key={routine.text} title={routine.text} />
          ))}
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm + 2 }}>
            <Icon name={plan.needle.length > 0 ? 'star' : 'star-outline'} size={20} color={colors.brand} />
            <Text color={plan.needle.length > 0 ? colors.inkFaint : colors.ink}>
              {plan.needle.length > 0 ? `Picked ${plan.needle.length} for today` : 'Pick today’s focus'}
            </Text>
          </View>

          {plan.needle.map((title) => (
            <PreviewLine key={title} title={title} focused />
          ))}

          {evening.length > 0 ? (
            <>
              <PreviewHeader label="Evening" />
              {evening.map((routine) => (
                <PreviewLine key={routine.text} title={routine.text} />
              ))}
            </>
          ) : null}
        </View>
      </Scroll>
    </OnboardingScaffold>
  )
}
