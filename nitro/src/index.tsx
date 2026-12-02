// Keep this import first: it installs globals the rest of the app relies on.
import './globals'

import { Application, processColor, renderRoot, ViewController, Window } from 'nitro-ui-renderer'

import { App } from './App'
import { holdSplash } from './platform/splash'
import { colors } from './theme/tokens'

// `registerApp` would do this with a white background and no launch screen.
Application.registerRoot((scene) => {
  const controller = new ViewController()
  controller.view.setBackgroundColor(processColor(colors.paper))
  const window = new Window(scene, controller)
  holdSplash(window)
  renderRoot(<App />, controller)
  return window
})
