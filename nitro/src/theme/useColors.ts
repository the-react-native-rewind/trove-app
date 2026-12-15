import { useColorScheme } from 'nitro-ui-renderer'

import { colorsFor, labelChipsFor, type ColorScheme, type Palette } from './tokens'

/** The light or dark scheme the phone is set to. Re-renders when it changes. */
export function useScheme(): ColorScheme {
  return useColorScheme() === 'dark' ? 'dark' : 'light'
}

/**
 * The palette for the phone's light or dark setting. Call it at the top of a
 * component and read colours from it; the component re-renders when the
 * setting changes.
 */
export function useColors(): Palette {
  return colorsFor(useScheme())
}

/** Label chip tints for the current scheme. */
export function useLabelChips() {
  return labelChipsFor(useScheme())
}
