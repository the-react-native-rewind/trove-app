// Keeps the native launch screen up until the first real screen is ready.

import { Platform } from 'nitro-ui-core'
import type { Window } from 'nitro-ui-renderer'

let launchWindow: Window | undefined
let hidden = false

/** Call before rendering, with the app's window. */
export function holdSplash(window: Window) {
  launchWindow = window
  // Android shows the launch theme from AndroidManifest.xml and ignores the
  // name. iOS needs a launch_screen.storyboard, which this project does not
  // have yet, and throws without one.
  if (Platform.OS === 'android') window.showSplashScreen('launch_screen')
}

/** Call once the first screen has committed. Safe to call more than once. */
export function releaseSplash() {
  if (hidden || launchWindow === undefined) return
  hidden = true
  if (Platform.OS === 'android') launchWindow.hideSplashScreen()
}
