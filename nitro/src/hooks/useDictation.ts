export type DictationHandler = (sessionTranscript: string, isFinal: boolean) => void

/**
 * Dictation through the OS speech recognizer.
 *
 * Not ported yet: NitroUI 0.2.1 has no speech API. `available` is false, so
 * callers hide the microphone, exactly as the Expo app does on a build without
 * the speech module.
 */
export function useDictation(_onTranscript: DictationHandler) {
  return {
    available: false,
    listening: false,
    start: async () => {},
    stop: () => {},
  }
}
