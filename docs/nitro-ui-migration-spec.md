# Trove on NitroUI: plan and status

Last updated 2026-12-08. This replaces the first draft of 2 December, whose
approach (mirroring the Expo app's logic and aliasing its packages to shims)
was dropped the same week in favour of a clean rewrite.

## 1. What this is

An experimental rewrite of Trove's iOS and Android app on
[NitroUI](https://nitro-ui.com) 0.2.1, on the `nitro-ui` branch. It is a test:
the branch is not meant to merge to `main`.

- The NitroUI app lives in `nitro/` and is self-contained. It shares no code
  with the Expo app at runtime.
- The Expo app at the repository root is untouched, apart from excluding
  `nitro/` from its typecheck. It is the "before" in any comparison and remains
  the web build. NitroUI has no web target.

## 2. Where it stands

| Area | State |
|---|---|
| Screens | All 27 routes are rewritten. No placeholders remain |
| Typecheck and bundle | Clean. 3.1 MB development bundle |
| Android, debug | Runs. Verified signed in on 3 December: onboarding, Today, the drawer, a circle's list, task detail, edit and new-action sheets, the circle menu |
| Android, release | Builds (33.6 MB APK, arm64) and runs. Nearly every screen that can be reached without a paid plan or an incoming link was walked through on 7 December (section 2.2) |
| iOS | Builds with Xcode 27.3 and runs in the simulator (iOS 27.3). Onboarding end to end, then Today, the drawer, a circle and its Members sheet, seen signed in on 7 December |
| Native modules | Six written. Kotlin compiled and mostly exercised; Swift compiled first time on Xcode 27, not yet exercised |
| Startup comparison video | Done like for like on iOS, both builds playing Trove's intro: `docs/media/nitro-ui-startup-comparison-ios.mp4`. The earlier Android one predates the port's intro. See section 2.1 |

### 2.1 Startup, measured

**iOS, like for like (8 December).** The port now plays the Expo app's intro
animation (`nitro/src/features/IntroSplash.tsx`, the same geometry, colours,
timings and easing) and shows the same launch screen (the logo on paper), so
both builds open identically. Both release builds were cold-launched five
times each on one iPhone 18 Pro simulator (iOS 27.3), signed out, landing on
the identical Welcome screen. Timed off the screen recording, from the first
frame of the system's launch animation to the first frame after which the
screen stops changing.

| | NitroUI | Expo |
|---|---|---|
| Launch to final screen, median | 1,167 ms | 2,617 ms |
| Range | 1,133 to 1,500 ms | 2,608 to 2,883 ms |

Both figures include the same 960 ms intro, so the gap of about 1,450 ms is
time before the intro starts: the Expo build holds its launch screen while the
JavaScript bundle and fonts load. Caveats: a simulator on a Mac, not a phone.
The Expo build was compiled with Xcode 26.6 and the NitroUI build with Xcode
27.3. Expo SDK 56 crashes at launch when built with the iOS 27 SDK, because
UIKit then requires the scene lifecycle and Expo's app delegate does not adopt
it. The video, `docs/media/nitro-ui-startup-comparison-ios.mp4`, plays the
median run of each at real speed, then at quarter speed.

**Android, before the port had its intro (4 December).** Both release builds,
cold-launched five times each on the same Pixel 9
emulator (API 36.1), signed out, landing on the identical Welcome screen.
Timed from the launch command (the system's `START` log line) to the first
frame of the settled final screen, read off the recorder's on-screen clock.

| | NitroUI | Expo |
|---|---|---|
| Launch to final screen, median | 627 ms | 1,579 ms |
| Range | 610 to 687 ms | 1,493 to 1,662 ms, plus one run of 4,794 ms |
| System "Displayed" (first frame), median of ten | about 170 ms | about 480 ms |

The headline gap is not all framework. The Expo app plays Trove's intro
animation (`src/components/AnimatedSplash.tsx`, 960 ms by design) before the
Welcome screen is clear; the NitroUI port has no intro animation. Taking 960 ms
off the Expo figure leaves about 620 ms, level with NitroUI. That subtraction
is arithmetic, not a measurement. What is measured and is the framework's
doing: NitroUI draws its first frame about 300 ms sooner.

The Android release build now has the intro too (it builds), but has not been
re-recorded.

Not measured: a signed-in start (session restore plus the Today query) or a
physical phone.

### 2.2 What has been seen running

On the release build, signed in as an anonymous test user made by the app's
own onboarding, 7 December:

- **Onboarding** end to end: name, four capture lists, routine days, circles
  review, the day preview.
- **Today**, the drawer, Android Back closing the drawer.
- **Insights** and **circle analytics**: the locked preview a free account
  gets, and the paywall behind it.
- **Account**: display name, the Goals beta switch, the Pro prompt behind API
  tokens, sign out.
- **Goals**: empty state, new goal, goal detail, marking it reached.
- **A circle**: the list, move up and down, the hold sheet, selection mode,
  marking done, the circle menu, settings (rename and colour, saved),
  members, completed actions and reopening one.
- **Projects**: the tab, creating one, the project screen, adding an action
  inside it through the five-step new-action sheet.
- **My Actions** and its menu. **New circle** sheet.
- **Signed out**: welcome, sign in, create account, the reset-password prompt.

Seven defects turned up on the way and are fixed on the branch:

1. A button stayed dimmed after a tap that navigated away.
2. Empty states inside lists showed only their icon; the title and text were
   clipped.
3. On Android, a sheet focused its first text field and raised the keyboard
   unasked.
4. Closing a form left the keyboard up over the screen behind it.
5. Android Back left the app instead of closing the drawer or leaving
   selection mode.
6. On iOS, onboarding's last step spun forever: the reset to Today left the
   old screen showing. Fixed in NitroUI's navigation package by a local patch
   (`nitro/patches/`, `nitro/UPSTREAM.md` bug 16).
7. Every sheet opened at full height. Sheets now measure their content and
   open at that height, which needed the same patch (bug 17).

Not seen, and why:

- **Paid-plan screens**: real Insights and analytics, API tokens and the
  Connect screen. The test account is free.
- **Screens reached by a link**: invite, OAuth consent, the password-reset
  form. NitroUI has no incoming-link API.
- **My completed actions**: its menu entry was seen, the screen was not
  opened. The circle's completed list, built the same way, was.
- **Creating an invite, creating an account by email, deleting an account**:
  left alone on purpose; they write to the real backend or send mail.
- **Open once, not reproduced**: straight after onboarding, the drawer button
  did nothing until the app was restarted. It worked on every later try.
- **iOS**: most signed-in screens. Seen: onboarding, Today, the drawer, a
  circle, the Members and New circle sheets, plus the signed-out screens.

## 3. How the NitroUI app is built

```
nitro/
  src/
    index.tsx, globals.ts   entry; installs crypto, WebSocket and window globals
    App.tsx                 providers and the navigator
    ui/                     component kit (24 files)
    nav/                    named routes, navigation commands, auth guard
    screens/                one file per route
    features/               everything else that was in src/components
    platform/               wrappers over native modules
    lib/, data/, providers/ Trove's logic, copied from ../src and edited
  Modules/                  local native modules, Swift and Kotlin
  PORTING.md                rules for rewriting a screen
  UPSTREAM.md               what NitroUI lacked and what could go upstream
```

Size: 15,600 lines of UI code in `ui`, `nav`, `screens` and `features`, against
15,700 in the Expo app's `app` and `components`. 7,800 lines of logic were
copied; 17 of those files were edited, where they imported a native package.

Three decisions shape the code:

1. **A rewrite, not an emulation.** Screens use NitroUI's own views, `layout`
   and `style` props, gesture recognizers, native `List` and navigation. There
   is no React Native compatibility layer.
2. **A kit that hides NitroUI's gaps.** NitroUI 0.2.1 has no pressable, switch,
   activity indicator, date picker, modal, controlled input or secure entry.
   `src/ui` builds each once.
3. **Named routes.** NitroUI has no file router. Routes are listed in
   `src/nav/routes.ts`; a small matcher maps the Expo app's paths onto them for
   links produced by shared logic.

## 4. What changed in behaviour

Each of these is forced by something NitroUI 0.2.1 cannot do. `nitro/UPSTREAM.md`
has the full list with the reason for each.

| Expo app | NitroUI app |
|---|---|
| Swipe a row for In progress, Done, Reopen | Hold the row for a sheet with the same actions |
| Drag to reorder | Drag by the handle, built in the app (`nitro/src/ui/DragList.tsx`); no scrolling while a row is held |
| Header collapses on scroll | Fixed header |
| Custom fade-and-slide modals | Native sheets sized to their content |
| Slide-over drawer with edge swipe | Drawer opened by a button |
| Fields save when you leave them | A Save button appears when the value changed |
| Rich markdown notes | Block-level markdown; inline marks show as plain text |
| In-app video | Opens in the system player |
| Photo and video picking | Not available yet |
| Dictation, the Today chime | Not available yet |
| Purchases | Not available; the paywall points to the iPhone app |
| Password reset, email confirmation, invite links | Cannot complete: NitroUI has no incoming-link API |
| Tablet and desktop layouts | Phone layout only |
| Accessibility labels | None: NitroUI has no accessibility props |

## 5. What is left

In rough order.

1. ~~A device to test on~~ Done on one Android emulator, and on the iOS
   simulator once Xcode 27 was installed.
2. ~~Check the screens not yet seen~~ Done for everything reachable (section
   2.2). The paid-plan and link-only screens remain.
3. ~~Launch the release build~~ Done: it starts in well under a second. The
   ten seconds seen earlier was the debug build.
4. ~~Record the startup comparison~~ Done signed out (section 2.1). A
   signed-in comparison needs a test account in each build.
5. **Walk the rest of the signed-in screens on iOS.** Onboarding, Today, the
   drawer and a circle work; the other screens and the Swift modules have not
   been exercised.
6. **Native work still unwritten:** incoming links, image picker, audio,
   speech, video.
7. **Loose ends:** the launch-screen hold is switched off; the Android launch
   icon is cropped by the system's circular mask; the drawer failure seen once
   after onboarding is unexplained.

## 6. Risks that have not gone away

- **The framework is days old.** The `nitro-ui-*` packages were first
  published on 2026-12-01. APIs changed three times in the week before.
- **JavaScript runs on the UI thread.** Debug startup blocked the main thread
  for several seconds. Release startup is fine (section 2.1); heavy screens
  under load have not been measured.
- **No accessibility support** rules out a store release for now.
- **The Swift half of the native code is barely exercised.** It compiles; the
  modules have not been called on iOS beyond start-up.
- **Mostly Android.** Every signed-in screen was seen on one Android
  emulator; iOS has covered only a few of them. No physical phone.
- **A patched dependency.** `nitro-ui-navigation` carries a local patch
  (`nitro/patches/`), applied by `bun install`. A NitroUI upgrade needs it
  re-made or merged upstream.
- **Invisible to UI automation in places.** Some in-screen sheets, and the
  first screen shown after signing in or out, are missing from Android's
  accessibility tree until the app restarts, so Maestro cannot drive them
  (`nitro/UPSTREAM.md`, bugs 10 and 11).

## 7. Running it

```sh
cd nitro
bun install
bun run start
bun run android --device <adb serial>
```

A release APK, for arm64 only:

```sh
cd nitro/android
./gradlew :app:assembleRelease -PnitroUIAbis=arm64-v8a
```

Without `-PnitroUIAbis` the APK carries x86_64 as well and is about 61 MB.

Needs Bun, JDK 17, Android SDK 36, NDK 29.0.14206865, CMake 3.22.1, Ninja, and
the repository root `.env`. The debug build opens a server picker on first
launch: choose "This computer" after `adb reverse tcp:8081 tcp:8081`.
