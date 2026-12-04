import { useMemo } from 'react'

/**
 * The rising chime that plays as Today's lines are ticked.
 *
 * Not ported yet: NitroUI 0.2.1 has no audio API and cannot bundle a .wav.
 * The hook keeps its shape so Today calls it as before; it stays silent until
 * an app-local Sound module exists.
 */
export function useMomentumChime(): { play: (count: number) => void; setStep: (count: number) => void } {
  return useMemo(() => ({ play: () => {}, setStep: () => {} }), [])
}
