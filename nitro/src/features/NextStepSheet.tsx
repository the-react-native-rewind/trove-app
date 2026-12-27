import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useAddSubstep } from '@/data/substeps'
import { ExampleLine } from '@/features/OutcomeGuide'
import { SheetInput } from '@/features/today/parts'
import { useIsWide } from '@/hooks/useIsWide'
import { hapticMedium } from '@/lib/haptics'
import { daysOpen, openForLabel } from '@/lib/stale'
import type { TaskWithRefs } from '@/lib/types'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

const EXAMPLES: { good: string; weak: string }[] = [
  { good: 'Find last year’s tax letters', weak: 'Sort out taxes' },
  { good: 'Text two plumbers for a quote', weak: 'Plumbing' },
]

/**
 * Asked of a stuck action: what is the very next thing you would do? The
 * answer becomes its first open sub-step, which also restarts its clock.
 */
export function NextStepSheet({
  task,
  visible,
  onClose,
}: {
  task: TaskWithRefs
  visible: boolean
  onClose: () => void
}) {
  const colors = useColors()
  const isWide = useIsWide()
  const addStep = useAddSubstep(task.id, task.space_id)
  const [draft, setDraft] = useState('')
  const openFor = openForLabel(daysOpen(task))

  function save() {
    const title = draft.trim()
    if (!title || addStep.isPending) return
    hapticMedium()
    addStep.mutate(
      { title },
      {
        onSuccess: () => {
          onClose()
          Toast.show({ type: 'success', text1: 'Next step added', text2: 'It’s on the action as a sub-step.' })
        },
        onError: () => Toast.show({ type: 'error', text1: 'Couldn’t add that step', text2: 'Please try again.' }),
      },
    )
  }

  return (
    <FadeSheet visible={visible} wide={isWide} scroll onClose={onClose} onClosed={() => setDraft('')}>
      <SheetBottom
        layout={{ padding: spacing.lg, gap: spacing.md }}
        style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
          <View layout={{ flex: 1, gap: spacing.xs }}>
            <Text variant="sectionHeading">{openFor ? `${openFor}, no progress.` : 'Stuck?'}</Text>
            <Text variant="meta" color={colors.inkSoft} numberOfLines={2}>
              {task.title}
            </Text>
          </View>
          <Pressable onPress={onClose} layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={24} color={colors.inkSoft} />
          </Pressable>
        </View>

        <View
          layout={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md }}
          style={{ background: colors.brandSoft, cornerRadius: radii.button }}
        >
          <Icon name="bulb-outline" size={18} color={colors.brandDeep} />
          <Text variant="body" color={colors.brandDeep} layout={{ flex: 1 }}>
            Research on follow-through finds that deciding the exact next thing you’ll do makes you much more likely to
            finish.
          </Text>
        </View>

        <View layout={{ gap: spacing.sm }}>
          <Text variant="bodyMedium">A good next step is small, physical, and doable today.</Text>
          <View layout={{ gap: spacing.xs }}>
            {EXAMPLES.map((example) => (
              <View key={example.good} layout={{ gap: 2 }}>
                <ExampleLine good text={example.good} />
                <ExampleLine good={false} text={example.weak} />
              </View>
            ))}
          </View>
        </View>

        <View layout={{ gap: spacing.sm }}>
          <Text variant="label" color={colors.inkSoft}>
            What’s the first thing you’d do?
          </Text>
          <SheetInput value={draft} onChangeText={setDraft} placeholder="The very next step" onSubmitEditing={save} />
        </View>

        <Button
          label="Add next step"
          size="md"
          haptic="none"
          disabled={!draft.trim()}
          loading={addStep.isPending}
          onPress={save}
        />
      </SheetBottom>
    </FadeSheet>
  )
}