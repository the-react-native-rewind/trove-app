// Ported from src/components/MomentumBadge.tsx.
//
// The bump and the ripple are NitroUI view animations instead of Reanimated
// values. NitroUI scales a view about its centre and has no transform origin,
// so the circle is also shifted left by half of what it grew: its right edge
// stays where it was, as `transformOrigin: 'right center'` kept it.
//
// Dropped: the accessibility label, and tabular figures (no font variants).

import { AnimationCurve, useColorScheme, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef } from 'react'

import { momentumAppearance, momentumScale } from '@/lib/today'
import { Text } from '@/ui/Text'

const SIZE = 30

/** Scales a view about its right edge. */
function place(view: ViewRef, scale: number) {
  view.setScale(scale, scale, 1)
  view.setTranslation(-((scale - 1) * SIZE) / 2, 0, 0)
}

/**
 * How many lines are ticked today, including zero. `pulse` increments on a new
 * tick so the circle bumps and a ring ripples. The resting size grows with the
 * count. Mounting with an existing count stays still.
 *
 * The box stays the resting circle, so the header's right inset does not grow
 * with the count. Scale is a transform from the right edge.
 */
export function MomentumBadge({ count, pulse }: { count: number; pulse: number }) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light'
  const appearance = momentumAppearance(count, scheme)
  const resting = momentumScale(count)
  const circle = useRef<ViewRef | null>(null)
  const ring = useRef<ViewRef | null>(null)
  const seen = useRef(pulse)
  // The size it mounts at. Later sizes are animated through the ref, so the
  // style prop must not change and snap the circle there first.
  const initial = useRef(resting).current

  useEffect(() => {
    const view = circle.current
    if (view === null) return
    view.animate(0.22, AnimationCurve.EaseOut, () => place(view, resting)).startAnimation()
  }, [resting])

  useEffect(() => {
    if (pulse === seen.current) return
    seen.current = pulse
    const view = circle.current
    const ripple = ring.current
    if (view === null || ripple === null) return

    const base = momentumScale(count)
    view.animate(0.12, AnimationCurve.EaseOut, () => place(view, base * 1.12)).startAnimation()
    // NitroUI animations have no sequence and report no completion.
    const settle = setTimeout(() => {
      view.animate(0.24, AnimationCurve.EaseOut, () => place(view, base)).startAnimation()
    }, 120)

    ripple.opacity = 0.35
    place(ripple, base)
    ripple.animate(0.52, AnimationCurve.EaseOut, () => {
      ripple.opacity = 0
      place(ripple, base * 1.55)
    }).startAnimation()

    return () => clearTimeout(settle)
    // Only a new pulse starts the bump. The count it reads is the one that
    // arrived with it.
  }, [pulse])

  return (
    <View layout={{ width: SIZE, height: SIZE }}>
      <View
        ref={ring}
        isUserInteractionEnabled={false}
        layout={{ position: 'absolute', top: 0, right: 0, width: SIZE, height: SIZE, borderWidth: 1.5 }}
        style={{ borderColor: appearance.ink, cornerRadius: SIZE / 2, opacity: 0 }}
      />
      <View
        ref={circle}
        layout={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}
        style={{
          background: appearance.fill,
          cornerRadius: SIZE / 2,
          scale: initial,
          translateX: -((initial - 1) * SIZE) / 2,
        }}
      >
        <Text font="HankenGrotesk_700Bold" size={15} lineHeight={18} color={appearance.ink}>
          {count}
        </Text>
      </View>
    </View>
  )
}
