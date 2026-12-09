// Ported from src/app/goal-new.tsx.

import { useState } from 'react'

import { useCreateGoal } from '@/data/goals'
import { EMPTY_GOAL_FORM, GoalForm, type GoalFormState } from '@/features/GoalForm'
import { goalDraftProblem, parseGoalValue } from '@/lib/goals'
import { useNav } from '@/nav/navigation'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Toast } from '@/ui/toast'

export function GoalNew() {
  const nav = useNav()
  const createGoal = useCreateGoal()
  const [form, setForm] = useState<GoalFormState>(EMPTY_GOAL_FORM)
  const [error, setError] = useState<string | null>(null)

  async function onCreate() {
    const problem = goalDraftProblem(form)
    setError(problem)
    if (problem) return
    try {
      await createGoal.mutateAsync({
        title: form.title,
        description: form.description,
        resultKind: form.resultKind,
        outcome: form.outcome,
        targetValue: parseGoalValue(form.targetValue),
        currentValue: parseGoalValue(form.currentValue) ?? 0,
        unit: form.unit,
        numberFormat: form.numberFormat,
      })
      nav.back()
    } catch {
      setError('We could not save that goal. Try again.')
      Toast.show({ type: 'error', text1: 'Couldn’t save that goal' })
    }
  }

  return (
    <Sheet
      title="New goal"
      footer={<Button label="Set the goal" onPress={() => void onCreate()} loading={createGoal.isPending} />}
    >
      <GoalForm value={form} onChange={setForm} error={error} />
    </Sheet>
  )
}
