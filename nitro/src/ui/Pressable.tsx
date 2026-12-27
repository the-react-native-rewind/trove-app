import { Platform } from 'nitro-ui-core'
import {
  AnimationCurve,
  GestureRecognizerState,
  LongPressGestureRecognizer,
  TapGestureRecognizer,
  View,
} from 'nitro-ui-renderer'
import { createContext, useContext, useMemo, useRef, type ComponentProps, type ReactNode } from 'react'

type ViewProps = ComponentProps<typeof View>

export type PressableProps = {
  children?: ReactNode
  onPress?: () => void
  /** Fires after a half-second hold. The tap that would follow is swallowed. */
  onLongPress?: () => void
  disabled?: boolean
  /** How the view responds to a finger: dim (default), or nothing. */
  feedback?: 'dim' | 'none'
  layout?: ViewProps['layout']
  style?: ViewProps['style']
  ref?: ViewProps['ref']
}

// A tap inside nested pressables reaches every one of them: NitroUI's
// recognizers do not stop at the innermost view. Each recognizer calls into
// JavaScript separately while the touch is delivered, so the candidates are
// collected until that delivery is over and only the innermost one runs.
const DepthContext = createContext(0)
let pending: { depth: number; run: () => void } | undefined

function claimTap(depth: number, run: () => void) {
  if (pending === undefined) {
    setTimeout(() => {
      const winner = pending
      pending = undefined
      winner?.run()
    }, 0)
  }
  if (pending === undefined || depth > pending.depth) pending = { depth, run }
}

const PRESSED_OPACITY = 0.55

// UIKit lets only one recognizer on a touch succeed. A zero-length long press
// succeeds the moment the finger lands, so on iOS it would swallow every tap
// and stop scrolling that starts on a button. iOS gets the tap alone, with a
// short dim when it fires in place of feedback while the finger is down.
const PRESS_WHILE_DOWN = Platform.OS !== 'ios'

/**
 * A view that responds to taps and long presses.
 *
 * NitroUI has no Pressable: touch is handled by gesture recognizers. Pressed
 * feedback animates natively on the view, so it costs no re-render.
 */
export function Pressable({
  children,
  onPress,
  onLongPress,
  disabled = false,
  feedback = 'dim',
  layout,
  style,
  ref,
}: PressableProps) {
  const depth = useContext(DepthContext) + 1
  // Opacity the view rests at, to return to after the pressed dim.
  const resting = typeof style?.opacity === 'number' ? style.opacity : 1
  const latest = useRef({ onPress, onLongPress, disabled, feedback, resting })
  latest.current = { onPress, onLongPress, disabled, feedback, resting }

  const hasLongPress = onLongPress !== undefined
  const recognizers = useMemo(() => {
    let heldLong = false

    const tap = new TapGestureRecognizer()
    tap.onTap = (_recognizer, view) => {
      if (latest.current.disabled) return
      if (heldLong) {
        heldLong = false
        return
      }
      if (!PRESS_WHILE_DOWN && latest.current.feedback === 'dim') {
        const restingOpacity = latest.current.resting
        view.opacity = restingOpacity * PRESSED_OPACITY
        view.animate(0.2, AnimationCurve.EaseOut, () => {
          view.opacity = restingOpacity
        }).startAnimation()
      }
      claimTap(depth, () => latest.current.onPress?.())
    }

    // A zero-length long press reports finger down and finger up. iOS never
    // attaches it, and each recognizer is a native object made as the row binds.
    function pressedFeedback() {
      const touch = new LongPressGestureRecognizer()
      touch.minimumPressDuration = 0
      let settle: ReturnType<typeof setTimeout> | undefined
      touch.onLongPress = (recognizer, view) => {
        const { disabled: isDisabled, feedback: currentFeedback, resting: restingOpacity } = latest.current
        if (isDisabled || currentFeedback === 'none') return
        // The fade back is lost when the tap navigates away: the view leaves the
        // window mid-animation and stays dimmed. Setting the value outright once
        // the fade should be over puts it right. The same timer covers a finger
        // up that is never reported.
        const settleAfter = (ms: number) => {
          if (settle !== undefined) clearTimeout(settle)
          settle = setTimeout(() => {
            settle = undefined
            try {
              view.opacity = latest.current.resting
            } catch {
              // The view was unmounted in the meantime.
            }
          }, ms)
        }
        if (recognizer.state === GestureRecognizerState.Began) {
          heldLong = false
          view.animate(0.08, AnimationCurve.EaseOut, () => {
            view.opacity = restingOpacity * PRESSED_OPACITY
          }).startAnimation()
          settleAfter(1500)
        } else if (
          recognizer.state === GestureRecognizerState.Ended ||
          recognizer.state === GestureRecognizerState.Cancelled ||
          recognizer.state === GestureRecognizerState.Failed
        ) {
          view.animate(0.18, AnimationCurve.EaseOut, () => {
            view.opacity = restingOpacity
          }).startAnimation()
          settleAfter(400)
        }
      }
      return touch
    }

    const base = PRESS_WHILE_DOWN ? [tap, pressedFeedback()] : [tap]
    if (!hasLongPress) return base

    const hold = new LongPressGestureRecognizer()
    hold.minimumPressDuration = 0.45
    hold.onLongPress = (recognizer) => {
      if (recognizer.state !== GestureRecognizerState.Began || latest.current.disabled) return
      heldLong = true
      latest.current.onLongPress?.()
    }
    return [...base, hold]
  }, [depth, hasLongPress])

  return (
    <DepthContext.Provider value={depth}>
      <View ref={ref} gestureRecognizers={recognizers} layout={layout} style={style}>
        {children}
      </View>
    </DepthContext.Provider>
  )
}
