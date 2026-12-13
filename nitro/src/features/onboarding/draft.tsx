// Ported from src/app/(onboarding)/_layout.tsx on the planner-best-day branch.
//
// The Expo app kept this state in the onboarding group's layout, so it lived
// only while that group was mounted. NitroUI has no nested layouts: the
// provider sits above the navigator for the whole session, and `reset()` does
// what unmounting the group used to do. `finish` calls it.
//
// Dropped: the layout's stack options (back gesture off, fade transition).
// NitroUI 0.2.1 cannot configure either. Planning tomorrow lands on Today; the
// Expo app opened the Planner on tomorrow (there is no route parameter for it
// here).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'

import { useApplyOnboarding } from '@/data/onboarding'
import { track } from '@/lib/analytics'
import { buildDayPlan, EMPTY_DAY, type OnboardingDay } from '@/lib/onboarding'
import { nav } from '@/nav/navigation'

/** The screens of "Build your day", in order. Names match analytics. */
export const ONBOARDING_STEPS = ['name', 'morning_why', 'morning', 'evening', 'needle', 'your_day'] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]

type OnboardingDraft = {
  name: string
  setName: (value: string) => void
  day: OnboardingDay
  // The setter form, so an edit always builds on the latest draft.
  setDay: Dispatch<SetStateAction<OnboardingDay>>
  /** Write the day and land in the Planner. Skip uses it too, with what there is. */
  finish: (how: { skippedAt?: OnboardingStep }) => Promise<void>
  finishing: boolean
  /** Back to an empty draft, for when onboarding is finished or abandoned. */
  reset: () => void
}

const OnboardingContext = createContext<OnboardingDraft | null>(null)

/** Shared draft carried across the onboarding steps. */
export function useOnboardingDraft(): OnboardingDraft {
  const ctx = useContext(OnboardingContext)
  if (!ctx) throw new Error('useOnboardingDraft must be used inside OnboardingDraftProvider')
  return ctx
}

/** Counts a step as seen once per mount. */
export function useStepViewed(step: OnboardingStep) {
  const seen = useRef(false)
  useEffect(() => {
    if (seen.current) return
    seen.current = true
    track('onboarding_step_viewed', { step, step_index: ONBOARDING_STEPS.indexOf(step) + 1 })
  }, [step])
}

export function OnboardingDraftProvider({ children }: { children: ReactNode }) {
  const apply = useApplyOnboarding()
  const [name, setName] = useState('')
  const [day, setDay] = useState<OnboardingDay>(EMPTY_DAY)
  const [finishing, setFinishing] = useState(false)
  const startedAt = useRef(Date.now())

  const reset = useCallback(() => {
    setName('')
    setDay(EMPTY_DAY)
    startedAt.current = Date.now()
  }, [])

  const value = useMemo<OnboardingDraft>(() => {
    async function finish(how: { skippedAt?: OnboardingStep }) {
      if (finishing) return
      setFinishing(true)
      if (how.skippedAt) track('onboarding_skipped', { at_step: how.skippedAt })
      const plan = buildDayPlan(day)
      try {
        const result = await apply.mutateAsync(plan)
        track('onboarding_completed', {
          morning_count: plan.morning.length,
          evening_count: plan.evening.length,
          needle_count: plan.needle.length,
          plan_day: result.isTomorrow ? 'tomorrow' : 'today',
          failed_count: result.failed,
          duration_s: Math.round((Date.now() - startedAt.current) / 1000),
        })
        reset()
        nav.home()
      } finally {
        setFinishing(false)
      }
    }
    return { name, setName, day, setDay, finish, finishing, reset }
  }, [name, day, finishing, apply, reset])

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>
}
