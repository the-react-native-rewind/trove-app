# What porting Trove to NitroUI turned up

A debrief from rewriting a shipping Expo app (27 routes, about 15,700 lines of
UI) against NitroUI 0.2.1, between 2 and 7 December 2026, since upgraded to
0.6.0 (section 0). It is written so the
findings can become upstream issues, documentation fixes or pull requests.
Nothing here has been filed.

How to read the evidence:

- **Android, verified** means it was seen on a Pixel 9 emulator (API 36.1).
- **Unverified** means the code typechecks and bundles but was never run.
- **iOS** was built once Xcode 27.3 was installed, and run in the simulator
  signed out. Unless a line says iOS, it was seen on Android.

## 0. Where this stands on 0.6.0

The app moved from 0.2.1 to 0.6.0 on 11 December 2026. Sections 1 to 5 were
written against 0.2.1 and are left as they were found, apart from the patch
file names. This section says what the upgrade changed.

The upgrade itself was small: every NitroUI package to 0.6.0, `nitro-links`
added for `Linking`, `createListDataSource` replaced by `new ListDataSource`
in six files, and both patches re-applied without edits. The native project
revision did not change, so `nitro-ui upgrade` asked for nothing.

Closed by the upgrade:

- Scroll events. `ScrollView` and `List` take `onScroll` since 0.4.0. Today's
  header collapses again (`src/features/CollapsingHeader.tsx`).
- Bug 5, `clearTimeout(undefined)` throwing. Fixed in 0.3.0. The guards in
  the kit are harmless and were left.

Not closed. Each has an open or draft pull request upstream, matched by
title on 11 December and not read in full:

| Gap | Upstream |
|---|---|
| Nested taps both fire (Android) | #645 draft |
| Touch location on tap and pan | #1108 |
| Styled spans inside text | #634, #1034 drafts |
| Controlled input, submit and focus events | #924 draft |
| Secure entry | #953 |
| Keyboard type | #905 |
| Input colour and font | #1058 |
| Auto-growing input | #1055 |
| Selectable text | #687 draft |
| `scrollTo` | #1064 |
| Pull to refresh on `ScrollView` | #1308 |
| Transparent modal | #875 |
| Sheet options (not fit-content) | #976, #977 |
| Header buttons | #1254 draft |
| `onLayout` | #1330 draft |
| AppState, alerts, clipboard, share | #987, #986, #1017, #1018 drafts |
| Haptics | #1368 |
| `crypto` random and UUID (no SHA-256) | #1041 |
| Activity indicator, switch | #689 draft, #806 |
| `.env` | #799, #801, #802, #1244 |
| Accessibility props | #861, #862, #874, #877 |
| Bug 3, last glyph on Android | #967, #923, #1383 |
| Bug 16, iOS stack reset | #1301 |
| Bug 18, Mac Catalyst | #1299 |

Community packages listed on nitro.directory cover haptics, clipboard and
share (`nitro-ui-haptics`, `nitro-ui-clipboard`, `nitro-ui-share`), video
(`nitro-ui-video`) and SVG (`nitro-ui-svg`). `nitro-ui-image-picker` 0.1.0
requires renderer 0.3.x and does not fit 0.6.0. None are used here; the
modules in `Modules/` stay.

Nothing upstream was found for: a `Pressable`, simultaneous recognizers on
iOS (bug 15), swipe actions, drag to reorder, strikethrough and letter
spacing, sections and sticky headers, a drawer, a `Modal`, incoming links
(`nitro-links` only opens URLs; issue #902), entering and layout animations,
an animation completion callback (issue #815), a standard `WebSocket`, a date
picker, audio and speech.

Three settings that new 0.6.0 apps get were considered. iOS now sets
`CADisableMinimumFrameDurationOnPhone` for 120 Hz. The two Android ones,
`android:enableOnBackInvokedCallback` (predictive back) and
`android:windowSoftInputMode="adjustResize"`, were left off because they
change back and keyboard behaviour and were not run on a device.

After the bump the first Android build failed in `:runtime:compileDebugKotlin`
with unresolved core classes such as `NitroActivityInitializer`. It was stale
output from 0.2.1, the same fault as bug 6. Deleting
`.nitro/android/runtime-build` and `android/app/build` fixed it.

Built on 0.6.0: iOS simulator (Release, launched signed in), Mac Catalyst
(Release) and Android (debug, arm64). Android and the Mac app were not run.
Bugs 2, 4, 7 and 9 to 14 have not been retested on 0.6.0.

## 1. What worked

- **The app runs.** Every screen reachable without a paid plan or an incoming
  link works signed in against the real Supabase backend, in a release build:
  onboarding, Today, the drawer, circles, projects, goals, insights, account,
  sign out. The list is in `docs/nitro-ui-migration-spec.md`, section 2.2.
  (Android, verified.)
- **Existing logic came across almost untouched.** 7,800 lines of data hooks
  and domain logic were copied in. Seventeen files needed edits, all where they
  imported a native package.
- **`@supabase/supabase-js` 2.117 works** for auth (password and anonymous),
  PostgREST, RPC, storage and edge functions, given two globals: a standard
  `WebSocket` and `crypto`. Realtime was not exercised.
- **`@tanstack/react-query` 5.108 works** once `globalThis.window` exists.
- **Native modules are quick to write.** `nitro-ui module <Name>` to a working
  Kotlin implementation was minutes per module.
- **`tsconfig.json` `paths` are honoured by the bundler.** Undocumented.
- **Native text is visible to UI automation.** `uiautomator dump` lists every
  `Text` as a `TextView` and every `TextInput` as an `EditText`, with bounds.
- **Release size.** Built for arm64 only, the NitroUI APK is 33.6 MB against
  74.1 MB for the Expo build of the same app (43 MB against 116 MB unpacked).
  The Expo figure includes Skia, Reanimated and other libraries the NitroUI
  build has no counterpart for, so this is not like for like.

- **Release startup.** Cold launch to the settled Welcome screen, signed out,
  median of five on the same emulator: 627 ms for NitroUI against 1,579 ms for
  the Expo build. About 960 ms of the Expo figure is Trove's own intro
  animation, which the port did not have then.
  The system's first-frame time is about 170 ms against about 480 ms.
  Like for like on iOS, with the port playing the same intro and launch
  screen: 1,167 ms for NitroUI against 2,617 ms for Expo, median of five on one
  iPhone 18 Pro simulator. Method and caveats are in
  `docs/nitro-ui-migration-spec.md`, section 2.1; the recordings are
  `docs/media/nitro-ui-startup-comparison-ios.mp4` and, for Android,
  `docs/media/nitro-ui-startup-comparison.mp4`.

Not measured: a signed-in start, and frame rates in release.

## 2. What NitroUI lacked, and what Trove did instead

Ordered by how much work each gap caused.

### Touch

| Missing | Effect on the port | What the port does |
|---|---|---|
| A `Pressable` | Used in every file | `src/ui/Pressable.tsx`: a tap recognizer plus a zero-length long press for pressed feedback |
| Arbitration between nested recognizers | A tap on a button inside a tappable row fired both handlers | Candidates are collected for one timer tick and only the innermost runs. Holds are not arbitrated; `TaskCard` carries its own guard |
| Swipe actions | Rows lost "In progress / Done / Reopen" | A sheet on long press. On the completed lists this is now the only way to reopen |
| A drag-to-reorder list | Today's lines and the circle list | `src/ui/DragList.tsx`: a pan recognizer on each row's handle, a translation on the dragged row (raised with z) and on the rows it passes. Rows are plain views in a scroll view, not `List` cells. It cannot scroll while a row is held, and it starts from the handle only |
| Touch location on a tap or pan | A slider cannot jump to the finger | The priority slider drags relative to where the thumb is; the track is not tappable |
| Hit slop | Small icon buttons | Padding on the pressable |

### Text and input

| Missing | Effect | What the port does |
|---|---|---|
| Nested or styled text spans | Inline bold, links mid-sentence, "name **note**" lines | Adjacent `Text` views in a row; markdown renders block-level only |
| Strikethrough | Completed titles | `Text` takes `strikethrough`; `Modules/ViewTraits` adds the line to the platform label after each render |
| Letter spacing, italic | Label styling | Dropped |
| Controlled `TextInput` (`value`) | Every form | `src/ui/Input.tsx` drives `setText`, tracking edits the parent has not rendered back yet |
| Secure entry | Password fields | iOS: `Modules/ViewTraits` sets the field secure, so password managers can fill it. Android: masked in `onBeforeTextChange`, real text kept in JS |
| Submit event | Return-to-add | `Input` takes `onSubmitEditing` and `blurOnSubmit`; `Modules/ViewTraits` answers the return key on single-line fields |
| Focus and blur events | Save-on-blur | A visible Save button |
| Keyboard type, content type for autofill, capitalisation, return-key type | Email, password and number fields | `Input` takes the React Native props and `Modules/ViewTraits` applies them to the platform field |
| Text colour, font and size on inputs | Inputs draw in the system font at 17pt | Accepted |
| Auto-growing input | Notes fields | Fixed heights |
| Selectable text | Server URL, tokens | A copy button only |

### Scrolling and lists

| Missing | Effect | What the port does |
|---|---|---|
| Scroll events | The collapsing header | In the renderer since 0.4.0 (`onScroll`) |
| `scrollTo` | Follow-the-list while capturing | Dropped |
| Pull to refresh on `ScrollView` | Today, task detail | iOS: `Scroll` takes `onRefresh`; `Modules/ViewTraits` adds a `UIRefreshControl`. Android and Mac: none. `List` has `refreshControl` in 0.6.0 |
| Keyboard dismissal by dragging | Any list holding a field | `Modules/ViewTraits` sets it; `Scroll` defaults to on-drag. `Keyboard.dismiss()` runs when a screen or sheet opens |
| Horizontal `ScrollView` | Media strip, segmented tabs | Wrapping rows; one horizontal `List` for the board |
| Sections, sticky headers, empty component on `List` | Grouped lists | Headings and empty states as their own row types |

### Navigation and presentation

| Missing | Effect | What the port does |
|---|---|---|
| Drawer navigator | The app's root | An in-screen overlay panel in `screens/Home.tsx`, opened by a button. No edge swipe |
| Transparent or self-sized modal | Eleven routes, the compact Pro prompt | Native sheets sized to their content, through a local patch (bug 17) |
| `Modal` component | Menus and bottom sheets inside a screen | `src/ui/Overlay.tsx`: each screen owns a layer its overlays draw into |
| Header customisation (font, buttons) | Every pushed screen | Headers drawn in the page (`src/ui/Header.tsx`) |
| Incoming links | Password reset, email confirmation, invites | Stubbed. These flows cannot complete |
| File-based routes | 31 route files | Named routes in `src/nav/routes.ts`, with a small path matcher for links |

### Animation and drawing

| Missing | Effect | What the port does |
|---|---|---|
| Entering, exiting and layout animations | Fades and slides throughout | Dropped |
| Animation completion and repeat | Sheet close, spinner | Timers of the same length; the spinner runs on animation frames |
| Animating layout properties | Progress bars that grow | They jump to their value |
| Blend modes, dashed borders, per-side borders | Logo, add tiles, hairlines | Opacity; solid borders; a `Divider` view. The intro draws each overlap as a circle in the multiplied colour, clipped to the circle beneath, placed on every animation frame |
| `onLayout` | Anything that measures itself | `getFrame()` in a layout effect |

### Platform services

All absent in 0.2.1 and all needed by Trove. `Modules/ViewTraits` and `Modules/Media` were written against 0.6.0 and have run on iOS builds only; their Kotlin compiles and is otherwise unverified.

| Need | Status in this repo |
|---|---|
| App foreground / background | `Modules/AppState`. Kotlin verified, Swift compiles |
| Haptics | `Modules/Haptics`. Kotlin runs, feel not checked on a device |
| Alerts | `Modules/Dialog`. Kotlin verified, Swift compiles |
| Clipboard | `Modules/Clipboard`. Unverified |
| Share sheet | `Modules/Share`. Unverified |
| `crypto` | `Modules/Crypto` plus a global. Kotlin verified, Swift compiles; the app starts on iOS, which needs it |
| Standard `WebSocket` | `src/platform/WebSocket.ts`. Constructs; never connected |
| Activity indicator, switch, date picker | Drawn in `src/ui` |
| Image picker and resize | `Modules/Media`: the system photo picker, returning a scaled JPEG or the video file |
| File upload | `Modules/Media.upload` streams a file to Supabase storage |
| Incoming links | The native projects catch them and `Modules/AppState` hands them to `src/platform/linking.ts` |
| Video playback | `Modules/Media.playVideo`: full screen in `AVPlayerViewController`; Android hands it to the device's player |
| Audio | `Modules/Media.playSound`: the Today chime, pitch following rate |
| Speech recognition | Not built. Microphones are hidden |
| In-app purchases | Not built. The paywall points to the iPhone app |
| Accessibility props | None exist. Not shippable to a store as it stands |
| `.env` | A script writes `src/env.generated.ts` |

## 3. Bugs found

Each was hit on Android with 0.2.1.

1. **Nested tap recognizers all fire.** A tap on a view inside another
   tappable view calls both `onTap` handlers, in separate JS calls. Related
   draft: #645.
2. **Resetting the stack under an open sheet crashes.** `CommonActions.reset`
   while a `presentation: 'modal'` screen is showing throws
   `IllegalStateException: Cannot show Fragment attached to a different
   FragmentManager` from `HybridNavigationStack.updateScreens`. Signing out
   from a sheet would hit this. `src/nav/navigation.ts` pops first.
3. **Text loses its last glyph.** A `Text` in a row measures a hair too narrow
   and drops its final character ("NitroTest" drew as "NitroTes"). A
   single-glyph icon drew as "…". This is issue #867. The kit appends a hair
   space to every string on Android and pins icons to a fixed square. The hair
   space shows up in the accessibility text, which will break exact-match
   selectors in tools such as Maestro.
4. **`view.opacity` is unreliable inside a gesture callback.** Reading it at
   touch-down to restore it later left views stuck dimmed.
5. **`clearTimeout(undefined)` throws.** Issue #903.
6. **A stale Kotlin incremental cache breaks the build after adding a module
   that takes a callback.** The generated code failed with "Unresolved
   reference 'Callback'". Deleting `.nitro/android/runtime-build/kotlin` fixed
   it.
7. **A view moved on every animation frame stops Android UI automation.**
   `uiautomator dump` never sees the app as idle. A native activity indicator
   (draft #689) would avoid the JS loop.
8. **`createClient` from Supabase throws at construction** with "Unknown
   JavaScript runtime without WebSocket support", even when realtime is unused,
   because no standard `WebSocket` exists.
9. **Debug startup blocks the main thread for seconds.** With a 3 MB
   development bundle, logcat reported one 7.9 second frame at launch and the
   app took about ten seconds to accept input. The release build does not
   have this: it reaches its first screen in about 0.6 seconds.
10. **Some overlay content is missing from the accessibility tree.** Two
    bottom sheets drawn in the kit's overlay layer (the row's hold sheet and
    the circle menu) were on screen but absent from `uiautomator dump`, while
    another overlay on the same build (the project form) dumped in full. Cause
    not investigated.
11. **After a navigation reset the new root screen has no accessibility
    nodes.** Following `CommonActions.reset` (sign-in, sign-out), the screen
    draws and takes touches but `uiautomator dump` stops at an empty
    `FrameLayout`. Screens pushed on top of it dump normally, and so does the
    same screen after an app restart. Seen on Today after onboarding and on
    Welcome after sign-out. Once, in this state, an overlay that the screen
    rendered did not appear at all.
12. **A sheet focuses its first text field on Android.** Presenting a
    `presentation: 'modal'` screen that contains a `TextInput` gives that
    input focus and raises the keyboard without the app asking. The kit calls
    `blur()` shortly after mount on inputs inside sheets.
13. **An animation is lost when its view leaves the window.** A fade started
    just before a push (pressed feedback returning to rest) never finishes,
    and the view is still dimmed when the screen comes back. The kit sets the
    final value outright once the fade should be over.
14. **Removing a focused `TextInput` leaves the keyboard up.** There is no
    keyboard API to dismiss it; the kit calls `blur()` as the input unmounts.
15. **Recognizers on one view cannot succeed together on iOS.** Nothing in the
    API sets a `UIGestureRecognizerDelegate`, so UIKit's default applies: only
    one recognizer on a touch succeeds. A tap with a zero-length long press
    (the obvious way to get pressed feedback) never fires its tap on iOS,
    while on Android both fire. The same code therefore behaves differently
    per platform. (iOS, verified.) The kit uses the tap alone on iOS. An
    option for simultaneous recognition, or a touch-down/up callback on the
    tap recognizer, would fix it.
16. **Resetting the stack can leave a removed screen showing on iOS.** React
    hands the stack its changes one child at a time, and the iOS stack calls
    an animated `setViewControllers` for each one. Resetting four screens to
    one starts five overlapping transitions, and UIKit can finish on a screen
    that no longer exists. In Trove, onboarding's last step resets to Today:
    the button kept spinning and Today never appeared. Android commits each
    change synchronously, so it isn't affected. (iOS, verified.) Fixed in
    `patches/nitro-ui-navigation@0.6.0.patch`: while the stack is on screen,
    changes are collected and applied once, after the commit.
17. **A sheet cannot fit its content.** `sheetAllowedDetents` accepts only
    fractions of the screen, so a sheet holding three rows still opens at
    full height (or at a guessed fraction, wrong on every other screen
    size). The same patch lets a value above 1 mean a height in points
    (dp on Android), capped at the tallest the sheet can be. The app measures
    its sheet's content in a layout effect and sets that height
    (`useFitSheetHeight` in `src/ui/Sheet.tsx`). On iOS UIKit adds the
    sheet's bottom safe area to a custom height, plus the keyboard's full
    height while it is up, and NitroUI's `useKeyboardInset` leaves out the
    part of the keyboard over the safe area, so the app subtracts those
    itself. Getting that wrong left a gap under a sheet's content whenever a
    field was focused. A built-in "fit content" detent would be simpler
    still.
18. **A Release build cannot start on a Mac.** The app builds for Mac
    Catalyst once the target allows it, but `NitroUIAppDelegate` loads the
    bundle from `Bundle.main.bundleURL`, and a Mac app keeps its resources
    in `Contents/Resources`. The bundle script already writes `main.hbc`
    there, so the app quits at launch with "Could not open main.hbc". (Mac
    Catalyst, verified.) Fixed in `patches/nitro-ui-runtime@0.6.0.patch`,
    which reads from `Bundle.main.resourceURL`. The open Mac Catalyst pull
    request (#1299) reads the same path; whether its Release build has the
    same fault was not run.

## 4. Toolchain notes

- **Xcode 27 is a hard requirement**, and the first error on an older Xcode is
  misleading: the project fails to open (format 110). With the format lowered
  it fails at package resolution, because the Swift packages declare tools
  version 6.4. The installation page lists Xcode 27 without saying why.
- Android builds from the starter with JDK 17, NDK 29.0.14206865 and Ninja.
  First build about 6 minutes; incremental builds 15 to 20 seconds.
- In a repository that also holds an Expo app, TypeScript resolves types for
  unlisted packages from the parent `node_modules`. It hides a missing
  dependency until bundling.
- **The app runs on a Mac from the iOS target**, as a Mac Catalyst app, on
  0.2.1: `SUPPORTS_MACCATALYST = YES` on the Debug and Release
  configurations, the patch for bug 18, and an ad-hoc signature
  (`bun run mac`). Every native dependency builds from source for the Mac,
  Hermes included. The Store configuration is left as it was, so the App
  Store archive is unchanged.
- There is no JS debugger. Errors were read from `adb logcat` and the in-app
  error sheet, which is good.

## 5. What could go upstream

Ranked by how useful it is to someone else and how ready it is.

| Candidate | Where | State |
|---|---|---|
| A WHATWG-shaped `WebSocket` over `nitro-networking` | `src/platform/WebSocket.ts` | Small, self-contained. Unblocks Supabase and anything else that expects the standard. Needs a real connection test |
| `AppState` | `Modules/AppState` | Requested in #902 and #916. Kotlin verified |
| `Dialog` (native alert) | `Modules/Dialog` | Requested in #499. Kotlin verified |
| `Haptics`, `Clipboard`, `Share` | `Modules/` | Requested in #916. Small; need device checks |
| `Crypto` (UUID, random bytes, SHA-256) | `Modules/Crypto` | Kotlin verified against a test vector |
| A `Pressable` built on recognizers, with nested-tap arbitration | `src/ui/Pressable.tsx` | A pattern every app will need; better fixed in the recognizers themselves |
| A controlled input wrapper | `src/ui/Input.tsx` | Documents the race with fast typing |
| Documentation: `tsconfig` paths, Supabase and TanStack Query setup, the Xcode 27 reason | Sections 1 and 4 | Ready to write up |
| The navigation patch: batched iOS stack updates, sheet heights in points | `patches/nitro-ui-navigation@0.6.0.patch` | Bugs 16 and 17. Small; iOS verified, Android compiled only |
| The runtime patch: load the bundle from the resources folder | `patches/nitro-ui-runtime@0.6.0.patch` | Bug 18. One line; Mac Catalyst verified, iOS unchanged |
| A drag-to-reorder column built on the pan recognizer | `src/ui/DragList.tsx` | iOS verified. Would be simpler with a touch location and a scroll offset |
| Bug reports 1, 2, 4, 6, 7, 10 to 18 | Section 3 | Each needs a minimal reproduction outside Trove. 15 and 16 are the most likely to bite others |

The Swift in `Modules/` compiles on Xcode 27.3 but has barely run. Each
module needs exercising on iOS before it is offered.
