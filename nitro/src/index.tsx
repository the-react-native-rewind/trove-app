// Keep this import first: it installs globals the rest of the app relies on.
import './globals'

import { Appearance, Application, processColor, renderRoot, ViewController, Window } from 'nitro-ui-renderer'

import { App } from './App'
import { holdSplash } from './platform/splash'
import { colorsFor, lightColors } from './theme/tokens'

// `registerApp` would do this with a white background and no launch screen.
Application.registerRoot((scene) => {
  const controller = new ViewController()
  controller.view.setBackgroundColor(processColor(lightColors.paper))
  const window = new Window(scene, controller)
  // The scheme can only be read once a window exists. Paint the root in the
  // paper of the phone's light or dark setting, and again when it changes.
  const paint = () => {
    const scheme = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light'
    controller.view.setBackgroundColor(processColor(colorsFor(scheme).paper))
  }
  try {
    paint()
    Appearance.addOnColorSchemeChangedListener(paint)
  } catch {
    // The root stays on light paper; the app's own views follow the setting.
  }
  holdSplash(window)
  renderRoot(<App />, controller)
  return window
})
