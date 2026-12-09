// Today's header: the day stepper and the progress line under it. Split out
// of src/components/TodayView.tsx; see ../TodayView.tsx for what the port
// changed.

import { GestureRecognizerState, PanGestureRecognizer, View } from 'nitro-ui-renderer'
import { useMemo, useRef } from 'react'

import { colors, spacing } from '@/theme/tokens'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

/**
 * A sideways flick that steps the day: left for the next one, right for the
 * one before. Same distances and speeds as the Expo app's gesture.
 *
 * NitroUI's pan has no activation offsets, so the direction is judged when
 * the finger lifts: it must have travelled mostly sideways.
 */
export function useDayPan(step: (delta: number) => void) {
  const latest = useRef(step)
  latest.current = step
  return useMemo(() => {
    const pan = new PanGestureRecognizer()
    pan.onPan = (recognizer, view) => {
      if (recognizer.state !== GestureRecognizerState.Ended) return
      const moved = recognizer.translation(view)
      const speed = recognizer.velocity(view)
      if (Math.abs(moved.x) < 32 || Math.abs(moved.y) > Math.abs(moved.x)) return
      const forward = moved.x < -48 || speed.x < -700
      const back = moved.x > 48 || speed.x > 700
      if (forward && !back) latest.current(1)
      else if (back && !forward) latest.current(-1)
    }
    return [pan]
  }, [])
}

/**
 * One-line header: menu · date · balance. Small chevrons flank the date, which
 * is the title; tapping it returns to today. Tinted green when off today.
 */
export function DayHeader({
  label,
  isToday,
  canBack,
  canForward,
  onBack,
  onForward,
  onToday,
  onMenu,
  onInsights,
}: {
  label: string
  isToday: boolean
  canBack: boolean
  canForward: boolean
  onBack: () => void
  onForward: () => void
  onToday: () => void
  onMenu: () => void
  onInsights: () => void
}) {
  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
      }}
    >
      <View layout={{ minWidth: 40, alignItems: 'flex-start', justifyContent: 'center' }}>
        <Pressable onPress={onMenu} layout={{ padding: spacing.xs }}>
          <Icon name="menu" size={26} color={colors.ink} />
        </Pressable>
      </View>
      <View layout={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
        <DayChevron icon="chevron-back" enabled={canBack} onPress={onBack} />
        <Pressable
          onPress={onToday}
          layout={{ flexShrink: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs }}
        >
          <Text variant="sectionHeading" color={isToday ? colors.ink : colors.brandDeep} numberOfLines={1}>
            {label}
          </Text>
        </Pressable>
        <DayChevron icon="chevron-forward" enabled={canForward} onPress={onForward} />
      </View>
      <View layout={{ minWidth: 40, alignItems: 'flex-end', justifyContent: 'center' }}>
        <Pressable onPress={onInsights} layout={{ padding: spacing.xs }}>
          <Icon name="stats-chart-outline" size={22} color={colors.ink} />
        </Pressable>
      </View>
    </View>
  )
}

function DayChevron({
  icon,
  enabled,
  onPress,
}: {
  icon: 'chevron-back' | 'chevron-forward'
  enabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      layout={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
      style={{ opacity: enabled ? 1 : 0.3 }}
    >
      <Icon name={icon} size={20} color={colors.inkSoft} />
    </Pressable>
  )
}

/** Thin momentum line under the header: how much of the day is done. */
export function DayProgress({ done, total, viewingFuture }: { done: number; total: number; viewingFuture: boolean }) {
  const target = total > 0 && !viewingFuture ? done / total : 0
  // NitroUI cannot measure the track or animate a width, so the fill is a
  // share of the track and moves to its new length at once.
  const fill: `${number}%` = `${Math.round(target * 1000) / 10}%`
  const label = total === 0 ? '' : viewingFuture ? `${total} planned` : `${done} of ${total} done`

  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.sm,
      }}
    >
      <View layout={{ flex: 1, height: 4, overflow: 'hidden' }} style={{ background: colors.hairline, cornerRadius: 4 }}>
        {target > 0 ? (
          <View layout={{ width: fill, height: 4 }} style={{ background: colors.brand, cornerRadius: 4 }} />
        ) : null}
      </View>
      {label ? (
        <Text variant="meta" color={colors.inkFaint} numberOfLines={1} align="end">
          {label}
        </Text>
      ) : null}
    </View>
  )
}
