// Ported from src/app/goal/[id].tsx.
//
// Changed: the "Where you are" number saved when its field lost focus or the
// keyboard's done key was pressed. NitroUI inputs report no blur, and the
// decimal keypad has no return key, so a Save button appears beside the field
// once the number has been edited.
// Dropped: right-aligned text in the number field.

import { View } from 'nitro-ui-renderer'
import { useRef, useState } from 'react'

import {
  useDeleteGoal,
  useGoal,
  useLinkGoalProject,
  useSetGoalAchieved,
  useSetGoalValue,
  useUpdateGoal,
} from '@/data/goals'
import { useAllProjects } from '@/data/projects'
import { GoalForm, type GoalFormState } from '@/features/GoalForm'
import { confirmDialog } from '@/lib/dialog'
import {
  goalDraftProblem,
  goalProgress,
  goalResultLabel,
  isGoalAchieved,
  parseGoalValue,
  type Goal as GoalRecord,
} from '@/lib/goals'
import { hapticLight, hapticSuccess } from '@/lib/haptics'
import { useNav, useParams } from '@/nav/navigation'
import { radii, resolveAccent, spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Input, type InputHandle } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Spinner } from '@/ui/Spinner'
import { StackScreen } from '@/ui/StackScreen'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

function formToGoal(goal: GoalRecord): GoalFormState {
  return {
    title: goal.title,
    description: goal.description ?? '',
    resultKind: goal.resultKind,
    outcome: goal.outcome ?? '',
    targetValue: goal.targetValue === null ? '' : String(goal.targetValue),
    currentValue: String(goal.currentValue),
    unit: goal.unit ?? '',
    numberFormat: goal.numberFormat,
  }
}

const cardLayout = { gap: spacing.sm, padding: spacing.lg }
const cardStyle = (colors: Palette) => ({ background: colors.surface, cornerRadius: radii.lg })
const projectRowLayout = { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 } as const

export function Goal() {
  const colors = useColors()
  const { id } = useParams<'Goal'>()
  const nav = useNav()
  const { data: goal, isLoading } = useGoal(id ?? '')
  const { data: projects = [] } = useAllProjects()
  const setValue = useSetGoalValue()
  const setAchieved = useSetGoalAchieved()
  const updateGoal = useUpdateGoal()
  const deleteGoal = useDeleteGoal()
  const linkProject = useLinkGoalProject()

  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<GoalFormState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [valueDraft, setValueDraft] = useState<string | null>(null)
  const valueInput = useRef<InputHandle | null>(null)

  if (isLoading) {
    return (
      <StackScreen title="Goal">
        <View layout={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <Spinner />
        </View>
      </StackScreen>
    )
  }

  if (!goal) {
    return (
      <StackScreen title="Goal">
        <EmptyState icon="flag-outline" title="That goal is gone" body="It may have been deleted." />
      </StackScreen>
    )
  }

  const reached = isGoalAchieved(goal)
  const counted = goal.resultKind === 'number'
  const progress = goalProgress(goal)
  const linkedIds = new Set(goal.projects.map((project) => project.id))
  const valueEdited = valueDraft !== null && valueDraft !== String(goal.currentValue)

  function startEditing() {
    if (!goal) return
    setForm(formToGoal(goal))
    setError(null)
    setEditing(true)
  }

  async function saveEdit() {
    if (!goal || !form) return
    const problem = goalDraftProblem(form)
    setError(problem)
    if (problem) return
    try {
      await updateGoal.mutateAsync({
        id: goal.id,
        draft: {
          title: form.title,
          description: form.description,
          resultKind: form.resultKind,
          outcome: form.outcome,
          targetValue: parseGoalValue(form.targetValue),
          currentValue: parseGoalValue(form.currentValue) ?? 0,
          unit: form.unit,
          numberFormat: form.numberFormat,
        },
      })
      setEditing(false)
    } catch {
      setError('We could not save that. Try again.')
    }
  }

  function commitValue() {
    if (!goal || valueDraft === null) return
    const next = parseGoalValue(valueDraft)
    setValueDraft(null)
    valueInput.current?.blur()
    if (next === null || next === goal.currentValue) return
    setValue.mutate(
      { id: goal.id, value: next },
      { onError: () => Toast.show({ type: 'error', text1: 'Couldn’t save that number' }) },
    )
  }

  async function onDelete() {
    if (!goal) return
    const ok = await confirmDialog({
      title: 'Delete this goal?',
      message: 'The projects tied to it stay where they are.',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    deleteGoal.mutate(goal.id, {
      onSuccess: () => nav.back(),
      onError: () => Toast.show({ type: 'error', text1: 'Couldn’t delete that goal' }),
    })
  }

  if (editing && form) {
    return (
      <StackScreen
        title="Edit goal"
        footer={
          <View layout={{ gap: spacing.sm }}>
            <Button label="Save" onPress={() => void saveEdit()} loading={updateGoal.isPending} />
            <Button label="Cancel" variant="ghost" onPress={() => setEditing(false)} />
          </View>
        }
      >
        <GoalForm value={form} onChange={setForm} error={error} />
      </StackScreen>
    )
  }

  return (
    <StackScreen title={reached ? 'Reached' : 'Goal'}>
      <View layout={{ gap: spacing.lg }}>
        <View layout={{ gap: spacing.xs }}>
          <Text variant="screenTitle" color={reached ? colors.inkSoft : colors.ink} strikethrough={reached}>
            {goal.title}
          </Text>
          {goal.description ? (
            <Text variant="body" color={colors.inkSoft}>
              {goal.description}
            </Text>
          ) : null}
        </View>

        <View layout={cardLayout} style={cardStyle(colors)}>
          <Text variant="label" color={colors.inkFaint}>
            {counted ? 'The number' : 'The result'}
          </Text>
          <Text variant="bodyMedium" color={colors.ink}>
            {goalResultLabel(goal)}
          </Text>
          {counted ? (
            <>
              <View layout={{ height: 6, overflow: 'hidden' }} style={{ background: colors.hairline, cornerRadius: 6 }}>
                <View
                  layout={{ height: 6, width: `${Math.round(progress * 100)}%` }}
                  style={{ background: colors.brand, cornerRadius: 6 }}
                />
              </View>
              <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text variant="meta" color={colors.inkFaint} layout={{ flex: 1 }}>
                  Where you are
                </Text>
                {valueEdited ? (
                  <Pressable onPress={commitValue} layout={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.xs }}>
                    <Text variant="meta" color={colors.brandDeep}>
                      Save
                    </Text>
                  </Pressable>
                ) : null}
                <View
                  layout={{ flexDirection: 'row', alignItems: 'center', width: 110, paddingHorizontal: spacing.md }}
                  style={{ background: colors.paper, cornerRadius: radii.button }}
                >
                  <Input
                    ref={valueInput}
                    value={valueDraft ?? String(goal.currentValue)}
                    onChangeText={setValueDraft}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    onSubmitEditing={commitValue}
                    layout={{ flex: 1, height: 40 }}
                  />
                </View>
              </View>
            </>
          ) : null}
        </View>

        <View layout={cardLayout} style={cardStyle(colors)}>
          <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="label" color={colors.inkFaint}>
              Projects serving this
            </Text>
            <Pressable
              onPress={() => {
                hapticLight()
                setPicking((open) => !open)
              }}
              layout={{ paddingVertical: spacing.xs, paddingLeft: spacing.sm }}
            >
              <Text variant="meta" color={colors.brandDeep}>
                {picking ? 'Done' : 'Link'}
              </Text>
            </Pressable>
          </View>

          {goal.projects.length === 0 && !picking ? (
            <Text variant="meta" color={colors.inkFaint}>
              Nothing tied to this yet. Link a project so the work behind it is visible here.
            </Text>
          ) : null}

          {!picking
            ? goal.projects.map((project) => (
                <View key={project.id} layout={projectRowLayout}>
                  <AccentDot color={resolveAccent(project.color)} size={10} />
                  <Text variant="body" numberOfLines={1} layout={{ flex: 1 }}>
                    {project.name}
                  </Text>
                  <Pressable
                    onPress={() => nav.push('Project', { id: project.spaceId, projectId: project.id })}
                    layout={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="chevron-forward" size={18} color={colors.inkFaint} />
                  </Pressable>
                </View>
              ))
            : projects.map((project) => {
                const linked = linkedIds.has(project.id)
                return (
                  <Pressable
                    key={project.id}
                    onPress={() => {
                      hapticLight()
                      linkProject.mutate(
                        { goalId: goal.id, projectId: project.id, linked: !linked },
                        { onError: () => Toast.show({ type: 'error', text1: 'Couldn’t change that link' }) },
                      )
                    }}
                    layout={projectRowLayout}
                  >
                    <Icon
                      name={linked ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={linked ? colors.brand : colors.inkFaint}
                    />
                    <Text variant="body" numberOfLines={1} layout={{ flex: 1 }}>
                      {project.name}
                    </Text>
                    <Text variant="meta" color={colors.inkFaint} numberOfLines={1}>
                      {project.spaceName}
                    </Text>
                  </Pressable>
                )
              })}

          {picking && projects.length === 0 ? (
            <Text variant="meta" color={colors.inkFaint}>
              No projects yet. Make one inside a circle first.
            </Text>
          ) : null}
        </View>

        <View layout={{ gap: spacing.sm }}>
          <Button
            label={reached ? 'Put it back in play' : 'Mark it reached'}
            variant={reached ? 'secondary' : 'primary'}
            onPress={() => {
              if (!reached) hapticSuccess()
              setAchieved.mutate(
                { id: goal.id, achieved: !reached },
                { onError: () => Toast.show({ type: 'error', text1: 'Couldn’t update that goal' }) },
              )
            }}
          />
          <Button label="Edit" variant="ghost" onPress={startEditing} />
          <Button label="Delete goal" variant="ghost" onPress={() => void onDelete()} />
        </View>
      </View>
    </StackScreen>
  )
}
