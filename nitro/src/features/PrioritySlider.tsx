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
// Dropped: the "4th of 20" label over the thumb. The neighbouring actions
// under the slider say where it lands.
//
// NitroUI has no onLayout either. The thumb is placed by measuring the track
// after each render and moving the view directly.

import { GestureRecognizerState, PanGestureRecognizer, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'

import { hapticSelection } from '@/lib/haptics'
import { importancePlace, type PlacementPeer } from '@/lib/importance'
import { clampImportance } from '@/lib/rank'
import { importanceColor, radii, spacing } from '@/theme/tokens'
import { useColors, useScheme } from '@/theme/useColors'
import { floatingShadow } from '@/ui/shadows'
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
  /** Open actions this one will be placed among. Drives the position and the neighbours shown. */
  peers: readonly PlacementPeer[]
  /** Set false where a heading above already names the field. */
  showLabel?: boolean
  /** What the action says, shown between its neighbours. */
  title?: string
}

function position(importance: number, peers: readonly PlacementPeer[]): number {
  return importancePlace(importance, peers).position
}

/**
 * Calm-to-urgent slider for where a new action sits in the list.
 * The track uses the same heat ramp as the urgency dots: warm neutral,
 * then honey, then terracotta. Drag anywhere along the track to move the thumb.
 * Under it, the actions either side of where it would land, so the choice is
 * made against real actions: less important than this one, more than that.
 */
export function PrioritySlider({ value, onChange, peers, showLabel = true, title }: Props) {
  const colors = useColors()
  const scheme = useScheme()
  const spot = importancePlace(value, peers)
  const thumbColor = importanceColor(value, scheme)
  const track = useRef<ViewRef | null>(null)
  const thumb = useRef<ViewRef | null>(null)
  const positionRef = useRef(spot.position)
  const valueRef = useRef(value)
  const latest = useRef({ onChange, peers })
  latest.current = { onChange, peers }

  /** Puts the thumb at `importance` along the track. */
  function place(importance: number) {
    const trackWidth = track.current?.getFrame().width ?? 0
    thumb.current?.setTranslation(trackWidth > 0 ? importance * trackWidth - THUMB / 2 : 0, 0, 0)
  }

  // Layout is solved before layout effects run, so the frames read here are
  // the ones just committed.
  useLayoutEffect(() => {
    positionRef.current = spot.position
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
      const nextPosition = position(clamped, latest.current.peers)
      if (nextPosition !== positionRef.current) {
        positionRef.current = nextPosition
        hapticSelection()
      }
      if (clamped === valueRef.current) return
      valueRef.current = clamped
      // Move the thumb now; the render that follows updates the neighbours.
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
      {spot.length > 1 ? (
        <View layout={{ gap: spacing.xs, marginTop: spacing.sm }}>
          <Neighbour caption="Not as important as" title={spot.above} fallback="Top of the list" />
          <View
            layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderWidth: 1 }}
            style={{ background: colors.surface, borderColor: thumbColor, cornerRadius: radii.button }}
          >
            <View layout={{ width: 8, height: 8 }} style={{ background: thumbColor, cornerRadius: 4 }} />
            <Text variant="bodyMedium" numberOfLines={2} layout={{ flex: 1 }}>
              {title?.trim() || 'This action'}
            </Text>
          </View>
          <Neighbour caption="More important than" title={spot.below} fallback="Bottom of the list" />
        </View>
      ) : null}
    </View>
  )
}

function Neighbour({ caption, title, fallback }: { caption: string; title: string | null; fallback: string }) {
  const colors = useColors()
  return (
    <View layout={{ gap: 2 }}>
      {title ? (
        <Text variant="meta" color={colors.inkFaint} layout={{ paddingHorizontal: spacing.sm }}>
          {caption}
        </Text>
      ) : null}
      <View
        layout={{ padding: spacing.sm, borderWidth: 1 }}
        style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.button, opacity: 0.6 }}
      >
        <Text variant="body" color={title ? colors.inkSoft : colors.inkFaint} numberOfLines={1}>
          {title ?? fallback}
        </Text>
      </View>
    </View>
  )
}
