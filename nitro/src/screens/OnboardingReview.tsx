// Changed from the Expo version:
// - A circle's name is edited in the system font at 17 points, not Fraunces at
//   20: NitroUI inputs take no font. The input spans the title row, so tapping
//   beside a short name still starts editing without a pressable around it.
// - The scroll view does not move a focused field clear of the keyboard
//   (`automaticallyAdjustKeyboardInsets`). The content gets bottom padding the
//   height of the keyboard instead, so any field can be scrolled into view.
// - The fades between stages and as a row joins the day are the kit's FadeIn,
//   with the Expo durations.
// - Hit slop is gone: the colour dot sits in a larger pressable instead.
// - Finishing clears the onboarding draft, which now outlives the flow.

import { useKeyboardInset, View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useApplyOnboarding } from '@/data/onboarding'
import { useOnboardingDraft } from '@/features/onboarding/draft'
import { OnboardingScaffold } from '@/features/onboarding/OnboardingScaffold'
import { ActionRow, RoutineRow } from '@/features/onboarding/ReviewRows'
import { formatDayLabel } from '@/lib/format'
import { hapticLight } from '@/lib/haptics'
import {
  onboardingPlanDay,
  routineOnDay,
  type OnboardingAction,
  type OnboardingPlan,
} from '@/lib/onboarding'
import { useNav } from '@/nav/navigation'
import { colors, radii, resolveAccent, spaceAccentOrder, spacing } from '@/theme/tokens'
import { Button } from '@/ui/Button'
import { Divider } from '@/ui/Divider'
import { FadeIn } from '@/ui/FadeIn'
import { Icon } from '@/ui/Icon'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { Text, type TextChild } from '@/ui/Text'

const EMPTY: OnboardingPlan = { circles: [], personal: { actions: [], routines: [] } }

/** The ending is three short looks: when the routines fall, the circles, the day. */
type Stage = 'routines' | 'circles' | 'day'

// The lists are steps 2 to 5; these follow them.
const STAGE_STEP: Record<Stage, number> = { routines: 6, circles: 7, day: 8 }

// Generous enough to hit without aiming at the letters.
const NAME_HEIGHT = 34

/**
 * A circle's name. The input is as wide as the title row, so tapping the space
 * beside a short name opens the keyboard too.
 */
function CircleName({
  value,
  onChangeText,
}: {
  value: string
  onChangeText: (name: string) => void
}) {
  return (
    <Input value={value} onChangeText={onChangeText} placeholder="Circle name" returnKeyType="done" layout={{ height: NAME_HEIGHT }} />
  )
}

const PERSONAL_COLOR = 'sage'

const DOT = 14
const DOT_TOP = 10
const DOT_SLOP = 8

function nextColor(current: string): string {
  const i = spaceAccentOrder.indexOf(current as never)
  return spaceAccentOrder[(i + 1) % spaceAccentOrder.length]
}

/** A short "2 actions" summary of what a circle holds. */
function actionSummary(actions: number): string {
  if (actions === 0) return 'Nothing yet'
  return `${actions} action${actions > 1 ? 's' : ''}`
}

/** Drop blank titles the person may have cleared before building. */
function tidy(plan: OnboardingPlan): OnboardingPlan {
  const actions = (list: OnboardingAction[]) => list.filter((a) => a.title.trim().length > 0)
  const routines = (list: OnboardingPlan['personal']['routines']) =>
    list.filter((r) => r.text.trim().length > 0)
  return {
    circles: plan.circles
      .filter((c) => c.name.trim().length > 0)
      .map((c) => ({ ...c, actions: actions(c.actions), routines: routines(c.routines) })),
    personal: { actions: actions(plan.personal.actions), routines: routines(plan.personal.routines) },
  }
}

/** Which stages there is anything to show on. The day always closes. */
function stagesFor(plan: OnboardingPlan): Stage[] {
  const hasRoutines = plan.personal.routines.length > 0
  const hasActions =
    plan.personal.actions.length > 0 || plan.circles.some((circle) => circle.actions.length > 0)
  const stages: Stage[] = []
  if (hasRoutines) stages.push('routines')
  if (hasActions) stages.push('circles')
  stages.push('day')
  return stages
}

/** One action, wherever it lives. `circle` is null for the Personal circle. */
type ActionRef = {
  circle: number | null
  index: number
  title: string
  today: boolean
  circleName: string
  color: string
}

function allActions(plan: OnboardingPlan): ActionRef[] {
  const out: ActionRef[] = []
  plan.circles.forEach((circle, ci) => {
    circle.actions.forEach((action, ai) => {
      out.push({
        circle: ci,
        index: ai,
        title: action.title,
        today: action.today,
        circleName: circle.name,
        color: circle.color,
      })
    })
  })
  plan.personal.actions.forEach((action, ai) => {
    out.push({
      circle: null,
      index: ai,
      title: action.title,
      today: action.today,
      circleName: 'Personal',
      color: PERSONAL_COLOR,
    })
  })
  return out.filter((action) => action.title.trim().length > 0)
}

function Heading({ children }: { children: TextChild }) {
  return (
    <Text font="Fraunces_600SemiBold" size={32} lineHeight={39}>
      {children}
    </Text>
  )
}

function Sub({ children }: { children: TextChild }) {
  return (
    <Text size={17} lineHeight={24} color={colors.inkSoft} layout={{ marginTop: spacing.sm }}>
      {children}
    </Text>
  )
}

const card = { padding: spacing.lg, gap: spacing.xs, borderWidth: 1 } as const
const cardStyle = { background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card } as const
const cardHead = { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm } as const
const headText = { flex: 1, gap: 2 } as const

// Flat rows with a hairline, the way the planner draws a day.
const dayRow = { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm } as const
const dayIcon = { width: 24, alignItems: 'center', justifyContent: 'center' } as const
const dayText = { flex: 1, paddingVertical: spacing.sm } as const

export function OnboardingReview() {
  const nav = useNav()
  const keyboard = useKeyboardInset()
  const draft = useOnboardingDraft()
  const apply = useApplyOnboarding()
  // Finishing clears the draft while this screen is still on its way out, so
  // it keeps showing the plan it finished with rather than an empty one.
  const [finished, setFinished] = useState<OnboardingPlan | null>(null)
  const plan = finished ?? draft.plan ?? EMPTY
  const [busy, setBusy] = useState(false)
  // Both fixed for the visit: the stages do not reshuffle as things are removed,
  // and the day does not flip under the person at 6pm.
  const [stages] = useState(() => stagesFor(plan))
  const [planned] = useState(() => onboardingPlanDay())
  const [stage, setStage] = useState<Stage>(stages[0])

  const position = stages.indexOf(stage)
  const isLast = position === stages.length - 1
  const dayLabel = planned.isTomorrow ? 'Tomorrow' : 'Today'
  const dayWord = dayLabel.toLowerCase()

  function edit(mutator: (p: OnboardingPlan) => void) {
    // Build on the plan as it is now: two quick edits in a row (typing a name,
    // say) must not each start from the copy this render closed over.
    draft.setPlan((current) => {
      const next = JSON.parse(JSON.stringify(current ?? plan)) as OnboardingPlan
      mutator(next)
      return next
    })
  }

  function setOnDay(action: ActionRef, on: boolean) {
    hapticLight()
    edit((p) => {
      const list = action.circle === null ? p.personal.actions : p.circles[action.circle].actions
      list[action.index].today = on
    })
  }

  function onBack() {
    if (position > 0) setStage(stages[position - 1])
    else nav.back()
  }

  async function onContinue() {
    if (!isLast) {
      setStage(stages[position + 1])
      return
    }
    setBusy(true)
    hapticLight()
    try {
      // Always runs: an empty plan creates nothing but still marks them onboarded,
      // so the gate lets them through to Today rather than looping back.
      await apply.mutateAsync(tidy(plan))
    } catch {
      // Even on a partial failure, send them in; whatever was created is there.
    }
    setFinished(plan)
    draft.reset()
    nav.home()
  }

  const actions = allActions(plan)
  const onDay = actions.filter((action) => action.today)
  const offDay = actions.filter((action) => !action.today)
  const routinesOnDay = plan.personal.routines.filter(
    (routine) => routine.text.trim() && routineOnDay(routine, planned.day),
  )

  return (
    <OnboardingScaffold
      step={STAGE_STEP[stage]}
      align="top"
      onBack={busy ? undefined : onBack}
      footer={
        <Button
          label={isLast ? 'Looks good' : 'Continue'}
          onPress={() => void onContinue()}
          loading={busy}
          haptic="none"
        />
      }
    >
      <Scroll
        layout={{ flex: 1 }}
        contentLayout={{ paddingTop: spacing.sm, paddingBottom: spacing.xl + keyboard, gap: spacing.xl }}
      >
        {/* A new key for each stage, so it fades in as the last one goes. */}
        <FadeIn key={stage} duration={220} layout={{ gap: spacing.xl }}>
          {stage === 'routines' ? (
            <>
              <View>
                <Heading>When do you do these?</Heading>
                <Sub>Tap the days for each routine.</Sub>
              </View>
              <View>
                {plan.personal.routines.map((routine, ri) => (
                  <View key={ri}>
                    <View layout={{ paddingVertical: spacing.sm }}>
                      <RoutineRow
                        routine={routine}
                        onChangeText={(text) => edit((p) => { p.personal.routines[ri].text = text })}
                        onChangeDays={(days) => edit((p) => { p.personal.routines[ri].days = days })}
                        onRemove={() => edit((p) => { p.personal.routines.splice(ri, 1) })}
                      />
                    </View>
                    <Divider />
                  </View>
                ))}
                {plan.personal.routines.length === 0 ? (
                  <Text color={colors.inkSoft}>No routines left. You can add some later.</Text>
                ) : null}
              </View>
            </>
          ) : null}

          {stage === 'circles' ? (
            <>
              <View>
                <Heading>Your circles</Heading>
                <Sub>
                  Everything you listed, in the circle it belongs to. Rename a circle, or take out
                  anything that shouldn’t be there.
                </Sub>
              </View>

              {plan.circles.map((circle, ci) => (
                <View key={circle.source} layout={card} style={cardStyle}>
                  <View layout={cardHead}>
                    <Pressable
                      onPress={() => edit((p) => { p.circles[ci].color = nextColor(p.circles[ci].color) })}
                      // Larger than the dot it holds, and pulled back by the
                      // difference so the dot sits where it would on its own.
                      layout={{
                        width: DOT + DOT_SLOP * 2,
                        height: DOT + DOT_SLOP * 2,
                        marginTop: DOT_TOP - DOT_SLOP,
                        marginHorizontal: -DOT_SLOP,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <View
                        layout={{ width: DOT, height: DOT }}
                        style={{ background: resolveAccent(circle.color), cornerRadius: DOT / 2 }}
                      />
                    </Pressable>
                    <View layout={headText}>
                      <CircleName
                        value={circle.name}
                        onChangeText={(name) => edit((p) => { p.circles[ci].name = name })}
                      />
                      <Text variant="meta" color={colors.inkFaint}>
                        {actionSummary(circle.actions.length)}
                      </Text>
                    </View>
                  </View>

                  <Divider layout={{ marginVertical: spacing.sm }} />

                  {circle.actions.map((action, ai) => (
                    <ActionRow
                      key={`a${ai}`}
                      action={action}
                      onChangeTitle={(title) => edit((p) => { p.circles[ci].actions[ai].title = title })}
                      onRemove={() => edit((p) => { p.circles[ci].actions.splice(ai, 1) })}
                    />
                  ))}
                </View>
              ))}

              {plan.personal.actions.length > 0 ? (
                <View layout={card} style={cardStyle}>
                  <View layout={cardHead}>
                    <View
                      layout={{ width: DOT, height: DOT, marginTop: DOT_TOP }}
                      style={{ background: resolveAccent(PERSONAL_COLOR), cornerRadius: DOT / 2 }}
                    />
                    <View layout={headText}>
                      <View layout={{ minHeight: NAME_HEIGHT, justifyContent: 'center' }}>
                        <Text font="Fraunces_500Medium" size={20}>
                          Personal
                        </Text>
                      </View>
                      <Text variant="meta" color={colors.inkFaint}>
                        {actionSummary(plan.personal.actions.length)}
                      </Text>
                    </View>
                  </View>

                  <Divider layout={{ marginVertical: spacing.sm }} />

                  {plan.personal.actions.map((action, ai) => (
                    <ActionRow
                      key={`pa${ai}`}
                      action={action}
                      onChangeTitle={(title) => edit((p) => { p.personal.actions[ai].title = title })}
                      onRemove={() => edit((p) => { p.personal.actions.splice(ai, 1) })}
                    />
                  ))}
                </View>
              ) : null}
            </>
          ) : null}

          {stage === 'day' ? (
            <>
              <View>
                <Heading>Here’s your {dayWord}</Heading>
                <Sub>
                  {offDay.length > 0 || onDay.length > 0
                    ? `Your routines are on it. Add anything else you want to do ${dayWord}.`
                    : `Your routines for ${dayWord} are on it.`}
                </Sub>
              </View>

              <View>
                <Text variant="label" color={colors.inkFaint} layout={{ marginBottom: spacing.xs }}>
                  {dayLabel} · {formatDayLabel(planned.day)}
                </Text>
                {routinesOnDay.map((routine, i) => (
                  <View key={`r${i}`}>
                    <View layout={dayRow}>
                      <View layout={dayIcon}>
                        <Icon name="repeat" size={16} color={colors.inkFaint} />
                      </View>
                      <Text layout={dayText}>{routine.text.trim()}</Text>
                    </View>
                    <Divider />
                  </View>
                ))}
                {onDay.map((action) => (
                  <FadeIn key={`${action.circle}-${action.index}`} duration={160}>
                    <View layout={dayRow}>
                      <View layout={dayIcon}>
                        <View
                          layout={{ width: 9, height: 9 }}
                          style={{ background: resolveAccent(action.color), cornerRadius: 5 }}
                        />
                      </View>
                      <Text layout={dayText}>{action.title.trim()}</Text>
                      <Pressable
                        onPress={() => setOnDay(action, false)}
                        layout={{ width: 32, height: 44, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icon name="close" size={18} color={colors.inkFaint} />
                      </Pressable>
                    </View>
                    <Divider />
                  </FadeIn>
                ))}
                {routinesOnDay.length === 0 && onDay.length === 0 ? (
                  <Text color={colors.inkSoft} layout={{ paddingVertical: spacing.sm }}>
                    Nothing on it yet.
                  </Text>
                ) : null}
              </View>

              {offDay.length > 0 ? (
                <View>
                  <Text variant="label" color={colors.inkFaint} layout={{ marginBottom: spacing.xs }}>
                    Add from your circles
                  </Text>
                  {offDay.map((action) => (
                    <View key={`${action.circle}-${action.index}`}>
                      <Pressable onPress={() => setOnDay(action, true)} layout={dayRow}>
                        <View layout={dayIcon}>
                          <Icon name="add" size={20} color={colors.brand} />
                        </View>
                        <Text color={colors.inkSoft} layout={dayText}>
                          {action.title.trim()}
                        </Text>
                        <Text variant="meta" color={colors.inkFaint} numberOfLines={1} layout={{ maxWidth: 110 }}>
                          {action.circleName}
                        </Text>
                      </Pressable>
                      <Divider />
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
        </FadeIn>
      </Scroll>
    </OnboardingScaffold>
  )
}
