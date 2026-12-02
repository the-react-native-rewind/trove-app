# NitroUI findings from the Trove port

A running list of what porting a real app to NitroUI 0.2.1 turned up, kept so
it can become upstream issues, docs fixes, or pull requests. Nothing here has
been filed.

## Works, but undocumented

- **`tsconfig.json` `paths` are honoured by the bundler.** Rolldown picks them
  up automatically, for both `@/*`-style aliases and bare package names. The
  docs say nothing about aliases. This is what lets an existing app's logic run
  unmodified: alias `expo-crypto`, `@react-native-async-storage/async-storage`
  and so on to small shims.
- **`@supabase/supabase-js` 2.117 bundles** with no patches. Nothing from
  `react-native` is pulled in.
- **`@tanstack/react-query` 5.108 bundles.** It needs `globalThis.window` to be
  defined before it is imported, or it runs in server mode (see PR #713).

- **NitroUI text is visible to Android UI automation.** `uiautomator dump`
  lists every `Text` as a `TextView` with its string and bounds, and
  `TextInput` as an `EditText` with its placeholder. Tools that match visible
  text (Maestro, agent-device) can find and tap elements. Icon-font glyphs show
  up as their private-use character, and gesture-recognizer views are not
  marked clickable, so anything without visible text has no handle.

## Gaps hit

| Gap | Where Trove hit it | Workaround in this repo | Upstream |
|---|---|---|---|
| `process.env` is typed and installed as a string | `src/lib/supabase.ts` reads `process.env.EXPO_PUBLIC_*` | Generated `src/env.generated.ts` | PRs #799, #801, #802 |
| No `crypto` global | Supabase auth, `expo-crypto` callers | `Modules/Crypto` + global in `src/globals.ts` | none found |
| No app lifecycle API | Supabase token auto-refresh | Stub that always reports `active` | issue #902 |
| No incoming-link API | Auth redirects, invites | Stub | issue #902 |
| No standard `WebSocket` global | `createClient` from `@supabase/supabase-js` throws "Unknown JavaScript runtime without WebSocket support" at construction, even with realtime unused | `src/shims/WebSocket.ts`, a WHATWG-shaped wrapper over `nitro-networking`, installed as a global | none found; a strong candidate to contribute |
| `Text` children must be strings | `{count}/{total}` in JSX is a type error | Template string | none found |
| Type resolution walks up into a parent `node_modules` | In a repo that also holds an Expo app, `expo-*` types resolve from the parent, hiding missing shims | Bundle audit | n/a (monorepo layout) |

## Toolchain

- **Xcode 27 is a hard requirement.** On Xcode 26.6 the project fails to open
  (project format 110). With the format lowered to 77 it fails at package
  resolution: the generated Swift package declares tools version 6.4. The
  installation page lists Xcode 27 but not why, and an older Xcode gives a
  confusing first error.
- Android builds cleanly from the starter with JDK 17, NDK 29.0.14206865 and
  Ninja. First build: about 6 minutes on an Apple Silicon Mac.

## Modules written here that could go upstream

Each lives in `Modules/` with no Trove-specific code.

- `Crypto`: `randomUUID`, `getRandomBytes`, `sha256`. Swift (CryptoKit,
  Security) and Kotlin (`java.security`).

## Found while building the component kit

| Finding | Detail |
|---|---|
| Nested gesture recognizers all fire | A tap on a view inside another tappable view calls both `onTap` handlers, in separate JS calls. `src/ui/Pressable.tsx` collects candidates for one timer tick and runs only the innermost. Related: draft PR #645 |
| Resetting the stack under an open sheet crashes (Android) | `CommonActions.reset` while a `presentation: 'modal'` screen is showing throws `IllegalStateException: Cannot show Fragment attached to a different FragmentManager` from `HybridNavigationStack.updateScreens`. Worked around in `src/nav/navigation.ts` by popping first |
| `view.opacity` read inside a gesture callback is unreliable | Reading it at touch-down to restore later left views stuck dimmed. The kit now derives the resting opacity from props |
| Stale Kotlin incremental cache after adding a module that uses `Callback` | First build after adding a module with a callback parameter failed with "Unresolved reference 'Callback'" in the generated code. Deleting `.nitro/android/runtime-build/kotlin` fixed it |
| A view animated on every frame blocks Android UI automation | `uiautomator dump` never sees the app as idle while a `requestAnimationFrame` loop moves a view (the kit's `Spinner`). A native activity indicator (draft PR #689) would avoid this |
| Uncontrolled `TextInput` needs care to control | Keys arrive faster than React re-renders, so writing `value` back with `setText` clobbers newer typing. `src/ui/Input.tsx` tracks edits the parent has not acknowledged yet |
| No secure text entry | `src/ui/Input.tsx` masks in `onBeforeTextChange` and keeps the real text in JS. PR #924 |
| `clearTimeout(undefined)` throws | Issue #903 |

## Modules written here that could go upstream (continued)

- `AppState`: current state and a change listener.
- `Haptics`: impact, notification, selection.
- `Dialog`: native alert with buttons, resolving to the pressed index.
- `Clipboard`: get and set text.
- `Share`: the system share sheet for text.
- `src/platform/WebSocket.ts`: a WHATWG-shaped WebSocket over `nitro-networking`.

The Swift halves of all six modules are written but have never been compiled:
this machine cannot build NitroUI for iOS (it needs Xcode 27).
