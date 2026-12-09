import { Haptics } from 'app-haptics'

/**
 * Shared touch feedback. Calls are safe to fire from any press: emulators and
 * devices in a power-saving mode often have no haptics engine, and a failure
 * must not block the action.
 */
function fire(run: () => void) {
  try {
    run()
  } catch {
    // Unavailable on this device.
  }
}

/** Primary buttons, tabs, toggles, chips, and segment taps. */
export function hapticLight() {
  fire(() => Haptics.impact('light'))
}

/** Creating a task. Firmer than a tap, quieter than finishing one. */
export function hapticMedium() {
  fire(() => Haptics.impact('medium'))
}

/** A control whose value changes while it moves, such as a date spinner. */
export function hapticSelection() {
  fire(() => Haptics.selection())
}

/** A task was marked done. */
export function hapticSuccess() {
  fire(() => Haptics.notification('success'))
}
