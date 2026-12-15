import { View, type ViewRef } from 'nitro-ui-renderer'
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'

import { useWindowSize } from '@/platform/window'
import { spaceAccents } from '@/theme/tokens'
import { useColors, useScheme } from '@/theme/useColors'

// A port of the Expo app's `src/components/AnimatedSplash.tsx`: same geometry,
// colours, timings and easing, so the two builds open the same way.

const D = 120
const HOLD_MS = 300
const SPREAD_MS = 560
const FADE_DELAY_MS = 560
const FADE_MS = 400
const TOTAL_MS = FADE_DELAY_MS + FADE_MS

type Dot = { x: number; y: number; dx: number; dy: number }
// Final logo geometry. dx/dy is the unit direction each circle flies when the splash opens.
const SAGE: Dot = { x: -26, y: -20, dx: -0.79, dy: -0.61 }
const HONEY: Dot = { x: 26, y: -20, dx: 0.79, dy: -0.61 }
const TERRACOTTA: Dot = { x: 0, y: 29, dx: 0, dy: 1 }

/** The colour `mix-blend-mode: multiply` gives for these colours stacked on one another. */
function multiply(...hexes: string[]) {
  const rgb = [1, 1, 1]
  for (const hex of hexes) {
    for (let i = 0; i < 3; i++) rgb[i] *= parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
  }
  return `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`
}

// The Expo splash multiplies each circle onto the paper overlay and onto the circles beneath it.
// On dark paper that would turn the circles black, so there they multiply only onto each other.
const SAGE_HEX = spaceAccents.sage
const HONEY_HEX = spaceAccents.honey
const TERRACOTTA_HEX = spaceAccents.terracotta

function fillsOn(base: string) {
  return {
    sage: multiply(base, SAGE_HEX),
    honey: multiply(base, HONEY_HEX),
    terracotta: multiply(base, TERRACOTTA_HEX),
    sageHoney: multiply(base, SAGE_HEX, HONEY_HEX),
    sageTerracotta: multiply(base, SAGE_HEX, TERRACOTTA_HEX),
    honeyTerracotta: multiply(base, HONEY_HEX, TERRACOTTA_HEX),
    all: multiply(base, SAGE_HEX, HONEY_HEX, TERRACOTTA_HEX),
  }
}

type Ref = RefObject<ViewRef | null>

function Circle({ ref, fill, clip = false, children }: { ref: Ref; fill?: string; clip?: boolean; children?: ReactNode }) {
  return (
    <View
      ref={ref}
      layout={{ position: 'absolute', top: 0, left: 0, width: D, height: D, overflow: clip ? 'hidden' : 'visible' }}
      style={{ background: fill, cornerRadius: D / 2 }}
    >
      {children}
    </View>
  )
}

/**
 * Cold-start splash: the three circles sit together as the logo, hold a beat,
 * then fly apart in their own directions and grow, opening the screen while the
 * paper overlay fades to reveal the app.
 *
 * NitroUI has no blend modes, so the overlaps the Expo app gets from
 * `mixBlendMode: 'multiply'` are drawn as circles in the multiplied colour,
 * clipped to the circle they overlap. Their offsets depend on the circles'
 * shared scale, which no single native animation curve follows, so every view
 * is placed on each animation frame, the way Reanimated drives the Expo one.
 */
export function IntroSplash({ onDone }: { onDone: () => void }) {
  const colors = useColors()
  const FILL = fillsOn(useScheme() === 'dark' ? '#FFFFFF' : colors.paper)
  const { width, height } = useWindowSize()
  const spread = useRef(0)
  spread.current = Math.max(width, height) * 0.55

  const overlay = useRef<ViewRef | null>(null)
  const sage = useRef<ViewRef | null>(null)
  const honey = useRef<ViewRef | null>(null)
  const terracotta = useRef<ViewRef | null>(null)
  // Copies of the sage and honey circles that clip the overlaps drawn on top.
  const sageClip = useRef<ViewRef | null>(null)
  const honeyClip = useRef<ViewRef | null>(null)
  const sageHoney = useRef<ViewRef | null>(null)
  const sageTerracotta = useRef<ViewRef | null>(null)
  const honeyTerracotta = useRef<ViewRef | null>(null)
  const all = useRef<ViewRef | null>(null)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useLayoutEffect(() => {
    const place = (progress: number, opacity: number) => {
      const scale = 1 + progress * 2.6
      const at = (dot: Dot) => ({
        x: dot.x + dot.dx * spread.current * progress,
        y: dot.y + dot.dy * spread.current * progress,
      })
      const s = at(SAGE)
      const h = at(HONEY)
      const t = at(TERRACOTTA)
      const circle = (ref: Ref, p: { x: number; y: number }) => {
        ref.current?.setTranslation(p.x, p.y, 0)
        ref.current?.setScale(scale, scale, 1)
      }
      // An overlap sits inside a scaled circle, so its offset is in that circle's units.
      const inside = (ref: Ref, from: { x: number; y: number }, to: { x: number; y: number }) => {
        ref.current?.setTranslation((to.x - from.x) / scale, (to.y - from.y) / scale, 0)
      }
      circle(sage, s)
      circle(honey, h)
      circle(terracotta, t)
      circle(sageClip, s)
      circle(honeyClip, h)
      inside(sageHoney, s, h)
      inside(sageTerracotta, s, t)
      inside(honeyTerracotta, h, t)
      inside(all, t, s)
      if (overlay.current) overlay.current.opacity = opacity
    }

    place(0, 1)
    let start: number | undefined
    let frame = requestAnimationFrame(function tick(time) {
      start ??= time
      const elapsed = time - start
      const spreadT = Math.min(Math.max((elapsed - HOLD_MS) / SPREAD_MS, 0), 1)
      const fadeT = Math.min(Math.max((elapsed - FADE_DELAY_MS) / FADE_MS, 0), 1)
      // Easing.in(Easing.cubic) and Easing.in(Easing.quad), as in the Expo app.
      place(spreadT ** 3, 1 - fadeT ** 2)
      if (elapsed >= TOTAL_MS) onDoneRef.current()
      else frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <View
      ref={overlay}
      isUserInteractionEnabled={false}
      layout={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      style={{ background: colors.paper }}
    >
      <View layout={{ width: D, height: D }}>
        <Circle ref={sage} fill={FILL.sage} />
        <Circle ref={honey} fill={FILL.honey} />
        <Circle ref={terracotta} fill={FILL.terracotta} />
        <Circle ref={sageClip} clip>
          <Circle ref={sageHoney} fill={FILL.sageHoney} />
          <Circle ref={sageTerracotta} fill={FILL.sageTerracotta} />
        </Circle>
        <Circle ref={honeyClip} clip>
          <Circle ref={honeyTerracotta} fill={FILL.honeyTerracotta} clip>
            <Circle ref={all} fill={FILL.all} />
          </Circle>
        </Circle>
      </View>
    </View>
  )
}
