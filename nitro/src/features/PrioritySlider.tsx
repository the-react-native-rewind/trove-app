// Ported from src/components/PrioritySlider.tsx.
//
// Changed: the original read the finger's position on the track, so a tap or a
// drag put the thumb under the finger. NitroUI reports no touch position, only
// how far a pan has moved, so the thumb is dragged from where it sits: it
// follows the finger by the distance travelled, wherever on the track the drag
// starts. Tapping the track does nothing.
//
// Dropped: keyboard stepping and the adjustable accessibility actions.
//
// NitroUI has no onLayout either. The thumb and the label are placed by
// measuring the track after each render and moving the two views directly.

import { GestureRecognizerState, PanGestureRecognizer, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'

import { hapticSelection } from '@/lib/haptics'
import { importanceLabel } from '@/lib/importance'
import { clampImportance } from '@/lib/rank'
import { importanceColor, radii, spacing } from '@/theme/tokens'
import { useColors, useScheme } from '@/theme/useColors'
import { cardShadow, floatingShadow } from '@/ui/shadows'
import { Text } from '@/ui/Text'

import { FieldLabel } from './form'

const THUMB = 26
const HIT = 44
const SEGMENTS = 28
const SEGMENT_COLORS = {
  light: Array.from({ length: SEGMENTS }, (_, index) => importanceColor(index / (SEGMENTS - 1), 'light')),
  dark: Array.from({ length: SEGMENTS }, (_, index) => importanceColor(index / (SEGMENTS - 1), 'dark')),
}

type Props = {
  value: number
  onChange: (importance: number) => void
  /** Open ranks this action will be placed among. Drives the live label. */
  peerRanks: readonly string[]
  /** Set false where a heading above already names the field. */
  showLabel?: boolean
}

/**
 * Calm-to-urgent slider for where a new action sits in the list.
 * The track uses the same heat ramp as the urgency dots: warm neutral,
 * then honey, then terracotta. Drag anywhere along the track to move the thumb.
 */
export function PrioritySlider({ value, onChange, peerRanks, showLabel = true }: Props) {
  const colors = useColors()
  const scheme = useScheme()
  const label = importanceLabel(value, peerRanks)
  const thumbColor = importanceColor(value, scheme)
  const track = useRef<ViewRef | null>(null)
  const thumb = useRef<ViewRef | null>(null)
  const tip = useRef<ViewRef | null>(null)
  const labelRef = useRef(label)
  const valueRef = useRef(value)
  const latest = useRef({ onChange, peerRanks })
  latest.current = { onChange, peerRanks }

  /** Puts the thumb at `importance` along the track, and the label above it, kept inside the track. */
  function place(importance: number) {
    const trackWidth = track.current?.getFrame().width ?? 0
    const tipWidth = tip.current?.getFrame().width ?? 0
    thumb.current?.setTranslation(trackWidth > 0 ? importance * trackWidth - THUMB / 2 : 0, 0, 0)
    const tipShift =
      trackWidth <= 0 || tipWidth <= 0
        ? 0
        : Math.min(Math.max(0, importance * trackWidth - tipWidth / 2), Math.max(0, trackWidth - tipWidth))
    tip.current?.setTranslation(tipShift, 0, 0)
  }

  // Layout is solved before layout effects run, so the frames read here are
  // the ones just committed, including the label's new width.
  useLayoutEffect(() => {
    labelRef.current = label
    valueRef.current = value
    place(value)
  })

  // The first commit can land before the sheet has its size.
  useEffect(() => {
    const frame = requestAnimationFrame(() => place(valueRef.current))
    return () => cancelAnimationFrame(frame)
  }, [])

  const recognizers = useMemo(() => {
    // Where the thumb sat, and how wide the track was, when the drag began.
    let startX = 0
    let width = 0

    function publish(next: number) {
      const clamped = clampImportance(next)
      const nextLabel = importanceLabel(clamped, latest.current.peerRanks)
      if (nextLabel !== labelRef.current) {
        labelRef.current = nextLabel
        hapticSelection()
      }
      if (clamped === valueRef.current) return
      valueRef.current = clamped
      // Move the thumb now; the render that follows settles the label.
      place(clamped)
      latest.current.onChange(clamped)
    }

    const pan = new PanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    pan.onPan = (gesture, view) => {
      if (gesture.state === GestureRecognizerState.Began) {
        width = view.getFrame().width
        startX = clampImportance(valueRef.current) * width
      }
      if (
        gesture.state !== GestureRecognizerState.Began &&
        gesture.state !== GestureRecognizerState.Changed &&
        gesture.state !== GestureRecognizerState.Ended
      ) {
        return
      }
      if (width <= 0) return
      publish((startX + gesture.translation(view).x) / width)
    }
    return [pan]
    // `place` reads only refs, so the first render's copy stays correct.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <View layout={{ gap: spacing.sm }}>
      {showLabel ? <FieldLabel>Importance</FieldLabel> : null}
      <View isUserInteractionEnabled={false} layout={{ height: 36, justifyContent: 'flex-end' }}>
        <View
          ref={tip}
          layout={{
            alignSelf: 'flex-start',
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs + 2,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.xs + 1,
            borderWidth: 1,
          }}
          style={{
            background: colors.surface,
            borderColor: colors.hairline,
            cornerRadius: radii.pill,
            boxShadow: cardShadow,
          }}
        >
          <View layout={{ width: 8, height: 8 }} style={{ background: thumbColor, cornerRadius: 4 }} />
          <Text variant="meta" color={colors.ink}>
            {label}
          </Text>
        </View>
      </View>
      <View ref={track} gestureRecognizers={recognizers} layout={{ height: HIT, justifyContent: 'center' }}>
        <View
          isUserInteractionEnabled={false}
          layout={{ height: 14, overflow: 'hidden', flexDirection: 'row' }}
          style={{ background: colors.priorityLow, cornerRadius: radii.pill }}
        >
          {SEGMENT_COLORS[scheme].map((color, index) => (
            <View key={index} layout={{ flex: 1 }} style={{ background: color }} />
          ))}
        </View>
        <View
          ref={thumb}
          isUserInteractionEnabled={false}
          layout={{
            position: 'absolute',
            left: 0,
            top: (HIT - THUMB) / 2,
            width: THUMB,
            height: THUMB,
            borderWidth: 3,
          }}
          style={{
            background: thumbColor,
            borderColor: colors.surface,
            cornerRadius: THUMB / 2,
            boxShadow: floatingShadow,
          }}
        />
      </View>
      <View
        isUserInteractionEnabled={false}
        layout={{ flexDirection: 'row', justifyContent: 'space-between' }}
      >
        <Text variant="meta" color={colors.inkFaint}>
          Least important
        </Text>
        <Text variant="meta" color={colors.inkFaint}>
          Most important
        </Text>
      </View>
    </View>
  )
}
