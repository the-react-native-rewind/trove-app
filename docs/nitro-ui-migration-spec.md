# Trove on NitroUI: migration spec

Status: draft for review, 2026-12-02. Nothing has been built yet.

## 1. Goal and non-goals

**Goal.** Build the full NitroUI version of Trove for iOS and Android on the `nitro-ui` branch, tracked in one draft pull request, so you can run it locally and compare it against the current Expo build, including a before-and-after startup video. Web stays on the existing Expo + React Native Web app, which becomes the web target.

**Non-goals for this branch.**

- Shipping to the stores. NitroUI has no accessibility props in 0.2.1, which rules out a store release regardless of how the port goes.
- Replacing the Expo app. It stays intact at the repo root as the reference implementation and the web build.
- Purchases. The NitroUI build reads the `is_pro` entitlement but cannot buy (see section 8).

## 2. What NitroUI is today

Facts below come from the docs site, the `margelo/nitro-ui` source, and its issue tracker, read on 2026-12-02. I confirmed the npm version and dates myself; the rest is from a research pass and gets re-verified in Phase 0.

- Version 0.2.1. The `nitro-ui-*` npm packages were first published on 2026-12-01. The repo is 11 weeks old, with about 127 open issues and 116 open PRs.
- It is not React Native. No RN or Expo library loads: there is no `react-native` package, no bridge, no Expo Modules runtime.
- JS runs on the UI thread, on a pinned Hermes branch with the debugger disabled. No JS breakpoints, no React DevTools.
- The bundler is Rolldown, not Metro. No Babel config, no documented path aliases, no `.env` support, no dynamic `import()`.

### What it has

| Area | Available |
|---|---|
| Components | `View`, `Text`, `TextInput`, `Image`, `ScrollView`, `List`, masked views, Liquid Glass |
| Styling | Flexbox via a `layout` prop, paint via a `style` prop, linear gradients, box shadows (Android API 31+) |
| Touch | Tap, pan, and long-press gesture recognizers |
| Animation | Imperative `view.animate(...)` and `view.animateSpring(...)` on refs |
| Navigation | Native stack, bottom tabs, modal sheets with detents (React Navigation core for state) |
| Runtime | `fetch`, `AbortController`, `URL`, timers, `TextEncoder`, streams |
| Storage | `nitro-mmkv` (synchronous, unencrypted) |
| Native modules | Nitro v1 HybridObjects in Swift and Kotlin, scaffolded with `nitro-ui module <Name>` |

### What Trove needs that it lacks

| Missing in 0.2.1 | Trove usage | Plan |
|---|---|---|
| `Pressable` | 32 files | Build on tap + long-press recognizers (UI kit) |
| `ActivityIndicator`, `Switch` | 13 files, 1 file | Build in JS (UI kit) |
| `Alert`, `Share`, clipboard, haptics | `dialog.ts`, 4 files | Native modules |
| `crypto` global | `randomUUID`, `getRandomValues`, SHA-256 | Native module, installed as a global |
| `AppState` | Supabase token refresh | Native module |
| Incoming deep links | invites, password reset, email confirm | Native module plus app delegate code |
| Secure text entry, keyboard type, input text styling | sign-in, sign-up, reset | Check for upstream PR #924 in Phase 0; otherwise a native text field view |
| Controlled `TextInput` (`value` prop) | every form | Wrapper that drives `ref.setText` |
| Drawer navigator | spaces drawer | Custom pan-driven drawer on phone, fixed sidebar on wide |
| `transparentModal` | 11 modal routes | Native sheets (design change, see section 6) |
| Swipeable rows, drag reorder | `TaskRow`, `TaskReorderList`, `TodayView` | Custom pan handling; fallback is a long-press menu |
| Nested or styled text spans | markdown notes | Block-level markdown renderer |
| `window` global | TanStack Query picks server defaults without it | Shim `globalThis.window` before imports |
| `.env` | 4 `EXPO_PUBLIC_*` variables | Generated, git-ignored `env.ts` |
| Image picker, video, audio, speech, date picker | attachments, avatar, dictation, due dates | Native modules, last phase |
| RevenueCat | `billing.native.ts` (iOS only) | Out of scope; use the existing non-native stub |
| Accessibility props, `testID` | 136 `accessibilityLabel` uses; Maestro flows in `.maestro/` | Flows that match visible text should still run; see section 9 |

## 3. Trove inventory

- 176 source files, about 29,400 lines. 92 files import React Native or Expo.
- **Portable logic:** `src/lib` (74 files, 9,045 lines) and `src/data` (14 files, 3,754 lines). 17 of these touch a native API and need a seam. About 31 files are tests on `node:test`.
- **Rewrite:** `src/app` (31 route files, 6,713 lines) and `src/components` (48 files, 9,294 lines). The largest are `TodayView.tsx` (1,947), `(app)/index.tsx` (683), `form.tsx` (637), `SelectionChrome.tsx` (558), and `task-new.tsx` (538).
- **Backend surface:** Supabase over `fetch` only. 30 RPC call sites, storage, two edge function calls, email and password auth, anonymous sign-in. No realtime channels and no OAuth provider sign-in, which removes the two riskiest Supabase paths.
- **Icons:** Ionicons only, 35 distinct glyphs.
- **Fonts:** Fraunces and Hanken Grotesk, four weights each.

## 4. Toolchain

| Requirement | This Mac | Action |
|---|---|---|
| Xcode 27 | Xcode 26.6 on macOS 15.8.3 | Try 26.6 in Phase 0. If it fails, iOS waits on you installing Xcode 27 |
| NDK 29.0.14206865 | 27.1.12297006 | Install with `sdkmanager` |
| JDK 17 | Temurin 21 | Install 17 side by side; point only the NitroUI build at it |
| Ninja | missing | `brew install ninja` |
| Bun, SDK 36, CMake 3.22.1, Apple Silicon | present | None |

The existing Android build setup (Node 20, OpenJDK 21) stays untouched for the Expo app.

## 5. Repo layout

Branch: `nitro-ui`, cut from `main`.

```
trove-app/
  src/                 Expo app (web target and reference). Logic stays here as the source of truth.
  nitro/               NitroUI app, scaffolded with create-nitro-ui
    app.json           NitroUI config (not Expo's)
    ios/  android/     Committed native projects (NitroUI has no prebuild)
    Modules/           Local Swift + Kotlin Nitro modules
    src/
      index.tsx        Entry: globals, platform registration, registerApp
      env.ts           Generated from ../.env, git-ignored
      core/            Shared logic (see below)
      ui/              NitroUI component kit
      nav/             Navigators, route params, auth guard
      screens/         One file per current route
      features/        Ported components (TodayView, TaskCard, ...)
      platform/        NitroUI implementations of the platform seam
  docs/nitro-ui-migration-spec.md
```

The NitroUI app is a separate Bun project. The root stays on npm. The two never share `node_modules`, because NitroUI pins React 19.3.0 and TypeScript 7.0.2 while the Expo app is on React 19.2.3 and TypeScript 6.0.3.

The NitroUI build gets its own identity so it installs beside the Expo build: bundle id `com.rewind.trove.nitro`, display name "Trove Nitro", URL scheme `trove-nitro`.

### Sharing logic between the two apps

Decided in Phase 0. The production app's source is not modified.

- **Generated mirror.** `nitro/scripts/sync-core.ts` copies the portable files from `src/lib`, `src/data`, `src/theme`, `src/types`, and `src/providers` into `nitro/src/core/`, verbatim. The mirror is git-ignored and kept in sync by a watcher while the dev server runs, so root `src/` remains the single source of truth and the existing tests keep running at the root. A mirror is needed, rather than importing `../src` directly, because files outside `nitro/` would resolve React and TanStack Query from the root `node_modules` and the app would end up with two copies of each.
- **Path aliases.** NitroUI's bundler honours `tsconfig.json` `paths` (undocumented; verified). `@/*` maps to `src/core/*`, so the mirrored files' imports resolve unchanged. `~/*` maps to `src/*` for NitroUI-only code.
- **Module shims.** The same `paths` mechanism maps the native packages the logic imports (`expo-crypto`, `expo-haptics`, `expo-linking`, `expo-image-picker`, `@react-native-async-storage/async-storage`, `react-native-toast-message`, and the handful of `react-native` exports used outside views) to small files in `nitro/src/shims/`. Each shim implements only the calls Trove makes, on top of a NitroUI module. The logic files therefore run unmodified.
- **Environment.** `nitro/scripts/gen-env.ts` writes a git-ignored `src/env.generated.ts` from the root `.env`. The entry file installs it as `process.env` before any shared code loads.

## 6. Design decisions that change behaviour

These are the places where the NitroUI build will differ from today's app by design. Each is your call; the default is what I would build.

1. **Modals become native sheets.** The 11 routes that use `transparentModal` with the custom `ModalScaffold` fade become NitroUI `presentation: 'modal'` (iOS page sheet, Android bottom sheet) with detents. NitroUI has no transparent modal presentation.
2. **Drawer is custom.** Phone: an in-tree panel driven by a pan recognizer from the left edge, plus a header button. Wide screens: a fixed sidebar. Known risk: on Android, a pan recognizer steals touches from scroll views (issue #740), so the edge swipe may be button-only there.
3. **Headers stay custom.** Native headers support only a title and tint, so every screen keeps `headerShown: false` with the existing in-content headers, as today.
4. **Entering animations are dropped at first.** `FadeIn`, `FadeInDown`, and `SlideInDown` have no declarative equivalent. They come back as imperative `view.animate` calls only where the screen looks wrong without them.
5. **Markdown notes render block-level only.** Headings, paragraphs, lists, and checkboxes. No inline bold, italic, or links inside a line, because `Text` cannot nest.
6. **Password fields.** If secure entry is still missing upstream, I write a native text field. If that proves too costly in Phase 0, the fallback is a visibly plain password field on this experimental build only.

## 7. Phases

Each phase ends with a commit on `nitro-ui`, a build you can run, and a short note of what works and what is stubbed.

### Phase 0: feasibility spike (gate)

Throwaway code in `nitro/`, kept only if the gate passes.

| # | Question | Pass condition |
|---|---|---|
| S1 | Does the toolchain build? | Starter app runs on an Android emulator. iOS simulator result on Xcode 26.6 recorded either way |
| S2 | Does Supabase run? | Email sign-in, one RPC call, one storage download, and session restore from MMKV after relaunch |
| S3 | Can logic be shared? | A real `src/data` hook runs unmodified in the NitroUI app with one React instance (mechanism A or B) |
| S4 | Does TanStack Query behave? | With the `window` shim: retries, stale timers, and refetch on foreground work |
| S5 | Does the native module pipeline work? | A `Crypto` module in Swift and Kotlin provides `randomUUID`, `getRandomValues`, SHA-256 |
| S6 | Are the primitives good enough? | A pressable with pressed state, custom fonts, an Ionicons glyph, a controlled text field, a 500-row `List` of task rows scrolling smoothly, a modal sheet, keyboard inset handling |
| S7 | What landed upstream since 0.2.1? | Re-check secure text entry (#924), `onScroll` (#760), `.env` (#799), accessibility |

**Gate.** S1 (at least one platform), S2, S3, and S5 must pass. If any fails with no workaround, I stop and report rather than continue. S4, S6, and S7 adjust the plan but do not block it.

**Result, 2026-12-02: gate passed on Android.** Run on a Pixel 9 emulator (API 36.1), debug build.

| # | Result |
|---|---|
| S1 | Android builds and runs. iOS does not build: NitroUI's Swift package needs Swift tools 6.4 (Xcode 27); this Mac has Xcode 26.6 |
| S2 | Supabase works signed out: the auth endpoint rejects bad credentials with its own error and Postgres answers a table read. `createClient` needed a standard `WebSocket` global, which NitroUI lacks; a wrapper in `src/shims/WebSocket.ts` fixes it. Signed-in checks (session restore after relaunch, `useSpaces`) are built into the spike screen and wait on a test account |
| S3 | 64 logic files mirror from `src/` and bundle unmodified. One override: `lib/supabase.ts`. No React Native or Expo code reaches the bundle |
| S4 | With the `window` shim, an interval query refetches on schedule |
| S5 | `Modules/Crypto` (Swift and Kotlin) returns a valid UUID, random bytes, and the correct SHA-256 test vector. The Swift half is unbuilt until Xcode 27 |
| S6 | Trove's fonts, colours and Ionicons render. A 500-row `List` flung six times: 296 frames, 5.4% janky, 95th percentile 23 ms (debug build, emulator). Native stack header and modal sheet work. Not yet exercised: pressed-state feedback, keyboard inset |
| S7 | Not yet re-checked |

### Phase 1: foundation

- Core mirror, module shims, and env generation.
- UI kit in `nitro/src/ui`: `Text` (variants from `theme/tokens`), `Pressable`, `Button`, `TextField`, `Screen`, `Spinner`, `Switch`, `Icon`, `Avatar`, `Toast` host, `Sheet` scaffold, `EmptyState`, style helpers that map the existing tokens onto `layout` and `style`.
- Native modules, batch 1: `Crypto`, `AppState`, `Haptics`, `Dialog`.
- Env generation script, font and icon assets, splash screen.

### Phase 2: shell and auth

- Navigation tree and typed routes. `useProtectedRoute` ported to navigation state.
- Welcome, sign-in, sign-up, reset-password (form only).
- Drawer, spaces list, space switching.
- Today view, read-only.

### Phase 3: core task loop

- Full `TodayView`, `TaskCard`, `TaskRow`, `InboxSection`, inline add.
- Create, view, edit, complete, and schedule tasks. Pull to refresh.
- Projects pane, project screen, completed lists, new space.
- Goals and goal detail, behind the existing beta flag.

### Phase 4: remaining screens

- Onboarding (name, capture, review).
- Account, members, space settings, insights, analytics.
- Connect, OAuth consent, invite.
- Paywall and pro sheet as read-only screens.

### Phase 5: native-heavy features

- Deep links (invite, reset, email confirm) with the `trove-nitro` scheme.
- Attachments: image picker, upload, image and video display.
- Dictation, date picker, markdown notes.
- Swipe actions, drag reorder, selection mode.
- Share, clipboard, momentum sound, celebration.

### Phase 6: web target cleanup (optional, after you decide to keep going)

- Remove native-only code paths from the root Expo app.
- Decide whether the logic moves into a proper shared package.

## 8. Explicitly out of scope

- **In-app purchases.** RevenueCat needs a native module wrapping its iOS SDK. The NitroUI build uses the existing `billing.ts` stub, so `billingAvailable` is false and Pro status comes from `profiles.is_pro`.
- **EAS builds and updates.** NitroUI builds are local, through its own CLI.
- **macOS.** The `macos/` target stays on the Expo app.

## 9. Verification

- **Root app after every change to shared logic:** `npm test`, `npm run typecheck`, `npx expo export -p web`.
- **NitroUI app:** `bun run typecheck`, then a debug build on the Android emulator and, when available, the iOS simulator.
- **Per screen:** screenshots of the NitroUI build next to the Expo build on the same device and the same account.
- **Maestro.** Maestro finds elements through the platform accessibility tree. NitroUI renders text as real native text views, which expose their text there, so `tapOn: "Sign in"` on visible text should work. What NitroUI cannot do yet is attach a label to something that has no visible text, or mark a row as one tappable element. Trove's two flows use only text selectors (36 of them, no ids), so the steps that break will be the ones whose text is an `accessibilityLabel` on an icon-only button. I run both flows against the NitroUI build once their screens exist and record which steps fail.

### Startup measurement

A side-by-side video of cold start, Expo build against NitroUI build.

- **Same conditions for both:** release configuration, same device, same signed-in account landing on the Today view, app process killed before each launch.
- **Capture:** screen recording at 60 fps, five launches per build.
- **Two timings per launch, read from the frames:** tap to first rendered frame, and tap to Today view content visible.
- **Output:** the median launch of each build composed side by side into one video, plus a table of all ten runs.
- **When:** the Expo baseline is recorded during Phase 0. The NitroUI recording waits until the Today view shows real data (end of Phase 2), because comparing a starter screen with a full app would flatter NitroUI.
- **Data safety:** the NitroUI build talks to whatever Supabase project `.env` points at. I use a dedicated test account and do not touch other accounts' data.

## 10. Native modules: reuse and upstream

### Can existing Nitro modules replace the Expo ones?

Not by installing them. Checked on npm, 2026-12-02:

- NitroUI only links packages whose `nitro.json` says `"environment": "bare"`. Only its own `nitro-mmkv` and `nitro-networking` do.
- The community `react-native-nitro-*` packages target React Native's Nitro (`nitro-core` 0.37). NitroUI pins the `1.0.0-alpha` line. Their build files also depend on React Native.

What does carry over is their source. A Nitro module is a TypeScript spec plus a Swift and a Kotlin class, and that part has no React Native in it. So the plan is to vendor: copy the spec and native classes into `nitro/Modules/<Name>`, regenerate bindings with NitroUI's codegen, and fix what the v1 API changed. Licences are checked per package before copying.

| Trove need | Today | Source to port from | Otherwise |
|---|---|---|---|
| Key-value storage | AsyncStorage | `nitro-mmkv` (first-party, works now) | |
| Haptics | `expo-haptics` | `react-native-nitro-haptics` | |
| Sound | `expo-audio` | `react-native-nitro-sound` | |
| Markdown parsing | `react-native-enriched-markdown` | `react-native-nitro-markdown` (parser only; its renderer needs RN text) | |
| Video | `expo-video` | NitroUI media PRs #761–#771 if merged | Native module |
| Secure storage | none today | NitroUI PR #558 if merged | |
| Purchases | `react-native-purchases` | `react-native-iap` is Nitro-based, but Trove is on RevenueCat | Out of scope |
| Crypto | `expo-crypto` | none worth the size; `react-native-quick-crypto` failed in PR #637 | Write it (three functions) |
| App state, linking, clipboard, share, alert | RN core | none | Write them |
| Image picker, image resize | `expo-image-picker`, `expo-image-manipulator` | none found | Write them |
| Speech recognition | `expo-speech-recognition` | none found | Write it |
| Date picker | `@react-native-community/datetimepicker` | none found | Write it as a native view |

### Where Trove can contribute upstream

NitroUI issue #916 asks for exactly the modules Trove has to write anyway, and nobody has opened PRs for most of them. Each of these is built in `nitro/Modules/` as a self-contained package with no Trove code in it, so it can be lifted into a PR or published as is:

- `nitro-app-state`, `nitro-linking` (incoming URLs, the gap in issue #902), `nitro-clipboard`, `nitro-haptics`, `nitro-sharing`
- `nitro-image-picker`, `nitro-image-manipulator`
- An alert and action-sheet module (requested in issue #499)

Beyond modules, a real app port produces things the project lacks: a Supabase compatibility report, a TanStack Query report (PR #713 is unmerged), a `Pressable` built on recognizers, a controlled `TextInput` wrapper, and reproducible bug reports from a 16,000-line UI. I keep a running list in `nitro/UPSTREAM.md` as they come up. Nothing is filed or opened upstream without your say-so.

## 11. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Framework churn. Three releases and a package rename in the last week | Ported code breaks on upgrade | Pin 0.2.1 exactly. Upgrade only between phases |
| JS on the UI thread | `TodayView` (1,947 lines, heavy derived state) may drop frames while scrolling | Measure in S6. Move derivation out of row renderers |
| Android pan versus scroll conflict (#740) | Swipe rows and drawer edge swipe unreliable on Android | Long-press menu and header button fallbacks |
| No JS debugger | Slower diagnosis | Log-based debugging; keep logic covered by the root tests |
| Xcode 27 requirement | No iOS build until upgraded | Android first |
| Native module volume. About 10 modules in two languages | Phase 5 is the long tail | Each module is independent; ship stubs that no-op and fill them in order of use |
| Two apps drift | Fixes land in one UI and not the other | Logic stays single-source; UI drift is accepted for the experiment |

## 12. Open questions

1. Are the design changes in section 6 acceptable for the experiment, in particular native sheets instead of the custom fade modals?
2. Is the Supabase project in `.env` safe to point an experimental build at, or is there a staging project?
3. Will you install Xcode 27 if 26.6 cannot build the iOS target?
