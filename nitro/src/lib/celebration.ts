import { Celebration } from 'app-celebration'

function fire(run: () => void) {
  try {
    run()
  } catch {
    // Native overlay unavailable on this platform or build.
  }
}

/** Punchy full-page burst for finishing one action. */
export function playActionSpark() {
  fire(() => Celebration.playActionSpark())
}

/** Full-screen confetti for clearing the day. */
export function playConfetti() {
  fire(() => Celebration.playConfetti())
}
