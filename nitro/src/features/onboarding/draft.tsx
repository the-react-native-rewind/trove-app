// The Expo app kept this state in the onboarding group's layout, so it lived
// only while that group was mounted. NitroUI has no nested layouts: the
// provider sits above the navigator for the whole session, and `reset()` does
// what unmounting the group used to do. Call it wherever onboarding ends.
//
// Dropped: the layout's stack options (back gesture off, fade transition).
// NitroUI 0.2.1 cannot configure either.

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'

import { EMPTY_LISTS, type OnboardingLists, type OnboardingPlan } from '@/lib/onboarding'

type OnboardingDraft = {
  name: string
  setName: (value: string) => void
  lists: OnboardingLists
  setLists: (value: OnboardingLists) => void
  plan: OnboardingPlan | null
  // The setter form, so an edit always builds on the latest plan rather than
  // the one captured when the screen rendered.
  setPlan: Dispatch<SetStateAction<OnboardingPlan | null>>
  /** Back to an empty draft, for when onboarding is finished or abandoned. */
  reset: () => void
}

const OnboardingContext = createContext<OnboardingDraft | null>(null)

/** Shared draft carried across the onboarding steps (name → lists → review). */
export function useOnboardingDraft(): OnboardingDraft {
  const ctx = useContext(OnboardingContext)
  if (!ctx) throw new Error('useOnboardingDraft must be used inside OnboardingDraftProvider')
  return ctx
}

export function OnboardingDraftProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState('')
  const [lists, setLists] = useState<OnboardingLists>(EMPTY_LISTS)
  const [plan, setPlan] = useState<OnboardingPlan | null>(null)

  const reset = useCallback(() => {
    setName('')
    setLists(EMPTY_LISTS)
    setPlan(null)
  }, [])

  const value = useMemo<OnboardingDraft>(
    () => ({ name, setName, lists, setLists, plan, setPlan, reset }),
    [name, lists, plan, reset],
  )

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>
}
