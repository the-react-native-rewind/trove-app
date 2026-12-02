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
