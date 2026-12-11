import { useEffect, useMemo } from 'react'

import { momentumPlaybackRate } from '@/lib/today'
import { media } from '@/platform/media'

// Original public-domain chime (see assets/sounds/LICENCE.txt in the repo
// root). The file is bundled with each native project: ios/NitroUI and
// android/app/src/main/res/raw.
const DING = 'momentum-ding.wav'

/**
 * The rising chime that plays as Today's lines are ticked.
 *
 * `play` sounds the ding at the pitch for that ticked count. The pitch
 * follows the playback rate, and the sound obeys the ring switch and mixes
 * with other audio. `setStep` is kept for the callers: the pitch is passed
 * with each play, so there is nothing to step down between ticks.
 */
export function useMomentumChime(): { play: (count: number) => void; setStep: (count: number) => void } {
  useEffect(() => {
    try {
      media.loadSound(DING)
    } catch {
      // The first tick loads it instead.
    }
  }, [])
  return useMemo(
    () => ({
      play: (count: number) => {
        try {
          media.playSound(DING, momentumPlaybackRate(count))
        } catch {
          // The device has no audio route for this tick.
        }
      },
      setStep: () => {},
    }),
    [],
  )
}
