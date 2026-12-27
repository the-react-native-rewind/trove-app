import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useAddSubstep } from '@/data/substeps'
import { SheetInput } from '@/features/today/parts'
import { useIsWide } from '@/hooks/useIsWide'
import { hapticMedium } from '@/lib/haptics'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

/** Adds one sub-step to an action, from the Planner's hold menu. */
export function AddSubstepSheet({
  task,
  onClose,
}: {
  /** The action to add to. Null closes the sheet. */
  task: { id: string; spaceId: string; title: string } | null
  onClose: () => void
}) {
  const colors = useColors()
  const isWide = useIsWide()
  // Kept while the sheet slides away, so its content does not vanish first.
  const [held, setHeld] = useState(task)
  if (task !== null && task.id !== held?.id) setHeld(task)
  const addStep = useAddSubstep(held?.id ?? '', held?.spaceId ?? '')
  const [draft, setDraft] = useState('')

  function save() {
    const title = draft.trim()
    if (!title || !held || addStep.isPending) return
    hapticMedium()
    addStep.mutate(
      { title },
      {
        onSuccess: () => {
          onClose()
          Toast.show({ type: 'success', text1: 'Sub-step added' })
        },
        onError: () => Toast.show({ type: 'error', text1: 'Couldn’t add that step', text2: 'Please try again.' }),
      },
    )
  }

  return (
    <FadeSheet visible={task !== null} wide={isWide} scroll onClose={onClose} onClosed={() => setDraft('')}>
      <SheetBottom
        layout={{ padding: spacing.lg, gap: spacing.md }}
        style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
          <View layout={{ flex: 1, gap: spacing.xs }}>
            <Text variant="sectionHeading">Add a sub-step</Text>
            <Text variant="meta" color={colors.inkSoft} numberOfLines={2}>
              {held?.title}
            </Text>
          </View>
          <Pressable onPress={onClose} layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={24} color={colors.inkSoft} />
          </Pressable>
        </View>
        <SheetInput value={draft} onChangeText={setDraft} placeholder="A small step you can do" autoFocus onSubmitEditing={save} />
        <Button
          label="Add sub-step"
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
