// Today's header: the day stepper and the progress line under it. Split out
// of src/components/TodayView.tsx; see ../TodayView.tsx for what the port
// changed.

import { GestureRecognizerState, PanGestureRecognizer, View } from 'nitro-ui-renderer'
import { useMemo, useRef } from 'react'

import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { FADE_IN_DOWN, FadeIn } from '@/ui/FadeIn'
import { GrowBar } from '@/ui/GrowBar'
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
  onRefresh,
  refreshing = false,
  showMenu = true,
  wide = false,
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
  /** Wide windows: a refresh button, as a Mac has no pull to refresh. */
  onRefresh?: () => void
  refreshing?: boolean
  /** False on wide windows, where the circles sidebar is always open. */
  showMenu?: boolean
  /** Wide windows: roomier padding. */
  wide?: boolean
}) {
  const colors = useColors()
  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        ...(wide ? { paddingHorizontal: spacing.xl, paddingTop: spacing.lg } : null),
      }}
    >
      <View layout={{ minWidth: 40, alignItems: 'flex-start', justifyContent: 'center' }}>
        {showMenu ? (
          <Pressable onPress={onMenu} layout={{ padding: spacing.xs }}>
            <Icon name="menu" size={26} color={colors.ink} />
          </Pressable>
        ) : null}
      </View>
      <View layout={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
        <DayChevron icon="chevron-back" enabled={canBack} onPress={onBack} />
        <Pressable
          onPress={onToday}
          layout={{ flexShrink: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs }}
        >
          <DateLabel label={label} color={isToday ? colors.ink : colors.brandDeep} />
        </Pressable>
        <DayChevron icon="chevron-forward" enabled={canForward} onPress={onForward} />
      </View>
      <View layout={{ minWidth: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.xs }}>
        {onRefresh ? (
          <Pressable onPress={onRefresh} disabled={refreshing} layout={{ padding: spacing.xs }}>
            <Icon name="refresh" size={22} color={refreshing ? colors.inkFaint : colors.ink} />
          </Pressable>
        ) : null}
        <Pressable onPress={onInsights} layout={{ padding: spacing.xs }}>
          <Icon name="stats-chart-outline" size={22} color={colors.ink} />
        </Pressable>
      </View>
    </View>
  )
}

// Stands in for a space in the title: a text holding only a plain space can
// measure as nothing wide.
const NO_BREAK_SPACE = '\u00A0'

/**
 * The date title, re-animated letter-by-letter whenever the day changes.
 *
 * Each letter is a text of its own in a row, as in the Expo app. A title too
 * long for the header runs past it instead of ending in an ellipsis.
 */
function DateLabel({ label, color }: { label: string; color: string }) {
  const chars = useMemo(() => label.split(''), [label])
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center' }}>
      {chars.map((ch, i) => (
        // Keyed by the label, so a new day mounts new letters and they enter again.
        <FadeIn key={`${label}-${i}`} delay={i * 14} duration={240} offsetY={FADE_IN_DOWN}>
          <Text variant="sectionHeading" color={color}>
            {ch === ' ' ? NO_BREAK_SPACE : ch}
          </Text>
        </FadeIn>
      ))}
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
  const colors = useColors()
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
export function DayProgress({
  done,
  total,
  viewingFuture,
  wide = false,
}: {
  done: number
  total: number
  viewingFuture: boolean
  /** Wide windows: lines up with the wide header. */
  wide?: boolean
}) {
  const colors = useColors()
  const target = total > 0 && !viewingFuture ? done / total : 0
  const label = total === 0 ? '' : viewingFuture ? `${total} planned` : `${done} of ${total} done`

  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: wide ? spacing.xl : spacing.lg,
        paddingBottom: spacing.sm,
      }}
    >
      {/* The fill slides to its new length over 340ms, as the Expo app's width did. */}
      <GrowBar fraction={target} height={4} duration={340} layout={{ flex: 1, alignSelf: 'center' }} />
      {label ? (
        <Text variant="meta" color={colors.inkFaint} numberOfLines={1} align="end">
          {label}
        </Text>
      ) : null}
    </View>
  )
}
