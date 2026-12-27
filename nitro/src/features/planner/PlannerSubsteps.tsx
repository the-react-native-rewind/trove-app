import { View } from 'nitro-ui-renderer'
import { useEffect, useRef } from 'react'

import { useSubsteps, useToggleSubstep } from '@/data/substeps'
import { hapticLight } from '@/lib/haptics'
import { plannerSubsteps } from '@/lib/substeps'
import { localToday } from '@/lib/today'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { FadeIn } from '@/ui/FadeIn'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

/**
 * Progress through an action's sub-steps, then up to five of them on the
 * day, tickable in place. A ticked step sinks below the open ones and stays,
 * struck through, until the day turns. When every step is ticked it asks
 * whether the action itself is done.
 */
export function PlannerSubsteps({
  taskId,
  canTick,
  onMore,
  onFinishAction,
}: {
  taskId: string
  canTick: boolean
  /** Opens the action, where every step is. */
  onMore: () => void
  onFinishAction: () => void
}) {
  const colors = useColors()
  const { data: steps = [] } = useSubsteps(taskId)
  const toggle = useToggleSubstep(taskId)
  // Steps on screen at first load appear as they are; a step that moves after a tick fades into its new place.
  const settled = useRef(false)
  useEffect(() => {
    if (steps.length > 0) settled.current = true
  }, [steps.length])
  if (steps.length === 0) return null
  const view = plannerSubsteps(steps, localToday())

  return (
    <View layout={{ gap: 2, paddingLeft: spacing.xs, paddingBottom: spacing.xs }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs }}>
        <View layout={{ flex: 1, height: 4, overflow: 'hidden' }} style={{ background: colors.hairline, cornerRadius: 2 }}>
          <View
            layout={{ width: `${Math.round((view.done / view.total) * 100)}%`, height: 4 }}
            style={{ background: colors.brand, cornerRadius: 2 }}
          />
        </View>
        <Text variant="meta" color={view.allDone ? colors.brand : colors.inkFaint}>
          {view.done}/{view.total} steps
        </Text>
      </View>
      {view.shown.map((step) => (
        <FadeIn key={`${step.id}:${step.done}`} enabled={settled.current} duration={220} offsetY={step.done ? -8 : 8}>
          <Pressable
            disabled={!canTick}
            onPress={() => {
              hapticLight()
              toggle.mutate(
                { id: step.id, done: !step.done },
                {
                  onError: () =>
                    Toast.show({ type: 'error', text1: 'Couldn’t update that step', text2: 'Please try again.' }),
                },
              )
            }}
            layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 }}
          >
            <Icon
              name={step.done ? 'checkmark-circle' : 'ellipse-outline'}
              size={18}
              color={step.done ? colors.brand : colors.inkFaint}
            />
            <Text
              variant="body"
              color={step.done ? colors.inkFaint : colors.inkSoft}
              strikethrough={step.done}
              numberOfLines={1}
              layout={{ flex: 1 }}
            >
              {step.title}
            </Text>
          </Pressable>
        </FadeIn>
      ))}
      {view.hiddenOpen > 0 ? (
        <Pressable onPress={onMore} layout={{ minHeight: 28, justifyContent: 'center', paddingLeft: 26 }}>
          <Text variant="meta" color={colors.inkFaint}>
            + {view.hiddenOpen} more
          </Text>
        </Pressable>
      ) : null}
      {view.allDone && canTick ? (
        <View
          layout={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginTop: spacing.xs,
            paddingVertical: spacing.xs,
            paddingHorizontal: spacing.sm,
          }}
          style={{ background: colors.brandSoft, cornerRadius: radii.button }}
        >
          <Text variant="meta" color={colors.brandDeep} layout={{ flex: 1 }}>
            Every step is ticked. Is the action done?
          </Text>
          <Pressable
            onPress={onFinishAction}
            layout={{ paddingVertical: 4, paddingHorizontal: spacing.md }}
            style={{ background: colors.brand, cornerRadius: radii.pill }}
          >
            <Text variant="meta" color={colors.onBrand}>
              Done
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  )
}
