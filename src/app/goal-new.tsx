import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import Toast from 'react-native-toast-message';

import { EMPTY_GOAL_FORM, GoalForm, type GoalFormState } from '@/components/GoalForm';
import { Button } from '@/components/ui/Button';
import { ModalScaffold } from '@/components/ui/ModalScaffold';
import { useCreateGoal } from '@/data/goals';
import { useSpaces } from '@/data/spaces';
import { goalDraftProblem, parseGoalValue } from '@/lib/goals';

export default function NewGoal() {
  const router = useRouter();
  const params = useLocalSearchParams<{ spaceId?: string }>();
  const { data: spaces = [] } = useSpaces();
  const createGoal = useCreateGoal();
  // Goals live in a circle. Opened from a circle's Goals tab, that circle;
  // opened from anywhere else, the personal circle.
  const circle =
    spaces.find((space) => space.id === params.spaceId) ??
    spaces.find((space) => space.is_default) ??
    null;
  const [form, setForm] = useState<GoalFormState>(EMPTY_GOAL_FORM);
  const [error, setError] = useState<string | null>(null);

  async function onCreate() {
    const problem = goalDraftProblem(form);
    setError(problem);
    if (problem) return;
    if (!circle) {
      setError('Pick a circle for this goal first.');
      return;
    }
    try {
      await createGoal.mutateAsync({
        spaceId: circle.id,
        title: form.title,
        description: form.description,
        resultKind: form.resultKind,
        outcome: form.outcome,
        targetValue: parseGoalValue(form.targetValue),
        currentValue: parseGoalValue(form.currentValue) ?? 0,
        unit: form.unit,
        numberFormat: form.numberFormat,
      });
      router.back();
    } catch {
      setError('We could not save that goal. Try again.');
      Toast.show({ type: 'error', text1: 'Couldn’t save that goal' });
    }
  }

  return (
    <ModalScaffold
      title={circle ? `New goal in ${circle.name}` : 'New goal'}
      footer={
        <Button
          label="Set the goal"
          onPress={() => void onCreate()}
          loading={createGoal.isPending}
        />
      }
    >
      <GoalForm value={form} onChange={setForm} error={error} />
    </ModalScaffold>
  );
}
