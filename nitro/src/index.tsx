// Keep this import first: it installs globals the rest of the app relies on.
import './globals'

import { registerApp } from 'nitro-ui-renderer'

import { App } from './App'

registerApp(App)
