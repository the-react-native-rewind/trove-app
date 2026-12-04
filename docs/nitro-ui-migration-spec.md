# Trove on NitroUI: plan and status

Last updated 2026-12-04. This replaces the first draft of 2 December, whose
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
| Android, debug | Runs. Verified signed in: onboarding, Today, the drawer, a circle's list, task detail, edit and new-action sheets, the circle menu |
| Android, release | Builds (33.6 MB APK) and launches to the Welcome screen. Signed-in screens not checked in release |
| iOS | Does not build. NitroUI needs Swift tools 6.4 (Xcode 27); this machine has Xcode 26.6 |
| Native modules | Six written. Kotlin compiled and mostly exercised; Swift never compiled |
| Startup comparison video | Done, signed out: `docs/media/nitro-ui-startup-comparison.mp4`. See section 2.1 |

### 2.1 Startup, measured

Both release builds, cold-launched five times each on the same Pixel 9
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

Not measured: a signed-in start (session restore plus the Today query), a
physical phone, or iOS.

Not yet seen on a device: account, members, circle settings, analytics,
insights, goals, completed lists, the project screen, paywall, connect, the
long-press sheet on rows, reordering, selection mode, sign-out.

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
| Drag to reorder | Move up / move down buttons |
| Header collapses on scroll | Fixed header |
| Custom fade-and-slide modals | Native full-height sheets |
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

1. **A device to test on.** Android works but opens emulator windows; iOS
   needs Xcode 27.
2. **Check the screens not yet seen** (listed in section 2) and fix what
   breaks. The agents that wrote them flagged specific doubts, collected in the
   commit history of 3 December.
3. ~~Launch the release build~~ Done: it starts in well under a second. The
   ten seconds seen earlier was the debug build.
4. ~~Record the startup comparison~~ Done signed out (section 2.1). A
   signed-in comparison needs a test account in each build.
5. **Compile the Swift modules** on Xcode 27 and run on iOS.
6. **Native work still unwritten:** incoming links, image picker, audio,
   speech, video.
7. **Loose ends:** Android Back should close the drawer and leave selection
   mode; the launch-screen hold is switched off; the Android launch icon is
   cropped by the system's circular mask.

## 6. Risks that have not gone away

- **The framework is days old.** The `nitro-ui-*` packages were first
  published on 2026-12-01. APIs changed three times in the week before.
- **JavaScript runs on the UI thread.** Debug startup blocked the main thread
  for several seconds. Release startup is fine (section 2.1); heavy screens
  under load have not been measured.
- **No accessibility support** rules out a store release for now.
- **Half the native code is unbuilt.** Every Swift file in `nitro/Modules` is
  untested.
- **Much of the UI is unseen.** Roughly two thirds of the screens typecheck
  and bundle but have not been looked at running.

## 7. Running it

```sh
cd nitro
bun install
bun run start
bun run android --device <adb serial>
```

Needs Bun, JDK 17, Android SDK 36, NDK 29.0.14206865, CMake 3.22.1, Ninja, and
the repository root `.env`. The debug build opens a server picker on first
launch: choose "This computer" after `adb reverse tcp:8081 tcp:8081`.
