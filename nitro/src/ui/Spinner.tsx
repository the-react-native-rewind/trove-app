import { View, type ColorValue, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef } from 'react'

import { useColors } from '@/theme/useColors'

export type SpinnerProps = {
  /** Diameter in points. Defaults to 20. */
  size?: number
  color?: ColorValue
}

/**
 * An indeterminate progress ring.
 *
 * NitroUI 0.2.1 has no activity indicator and its animations cannot repeat,
 * so this turns a dot around a faint track on animation frames.
 */
export function Spinner({ size = 20, color: colorProp }: SpinnerProps) {
  const colors = useColors()
  const color = colorProp ?? colors.brand
  const orbit = useRef<ViewRef | null>(null)

  useEffect(() => {
    let frame = 0
    const tick = (time: number) => {
      // One turn every 900 ms.
      orbit.current?.setRotation(((time % 900) / 900) * 360)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  const stroke = Math.max(2, Math.round(size / 8))
  const dot = stroke * 2
  return (
    <View layout={{ width: size, height: size }}>
      <View
        layout={{ position: 'absolute', top: 0, left: 0, width: size, height: size, borderWidth: stroke }}
        style={{ cornerRadius: size / 2, borderColor: color, opacity: 0.22 }}
      />
      <View ref={orbit} layout={{ position: 'absolute', top: 0, left: 0, width: size, height: size, alignItems: 'center' }}>
        <View
          layout={{ width: dot, height: dot, marginTop: -stroke / 2 }}
          style={{ background: color, cornerRadius: dot / 2 }}
        />
      </View>
    </View>
  )
}
