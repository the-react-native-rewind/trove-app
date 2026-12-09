# Porting Trove screens to NitroUI

How the NitroUI app in this folder is put together, and the rules for
rewriting a screen from the Expo app (`../src`) into it. Everything under
"Verified" was checked on a device.

## Layout of `src/`

| Folder | Holds |
|---|---|
| `lib/`, `data/`, `providers/`, `theme/`, `types/`, `hooks/` | Trove's logic, copied from `../src` and edited to call NitroUI directly. Use it as is. |
| `platform/` | Thin wrappers over native modules: storage, links, app state, window size, image picker. |
| `ui/` | The component kit. Screens are built from these. |
| `nav/` | Route names (`routes.ts`), navigation commands (`navigation.ts`), the navigator. |
| `screens/` | One file per route, named after the route: `screens/Task.tsx` exports `function Task()`. |
| `features/` | Everything else that used to be in `../src/components`, under the same file and export names. |

`@/…` is an alias for `src/…`.

## What NitroUI is not

It is not React Native. There is no `react-native` import, no `StyleSheet`, no
`Pressable`, no `FlatList`, no `Modal`, no Reanimated, no Expo package. Do not
reach for them and do not recreate their APIs. Write against
`nitro-ui-renderer` and the kit in `src/ui`.

## Views and styling

```tsx
import { View } from 'nitro-ui-renderer'

<View
  layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderWidth: 1 }}
  style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card }}
/>
```

- **`layout`** is geometry: `flex`, `flexGrow`, `flexShrink`, `flexDirection`,
  `flexWrap`, `gap`, `justifyContent`, `alignItems`, `alignSelf`, `width`,
  `height`, `min*`, `max*`, `aspectRatio`, `margin*`, `padding*`, `position`
  with `top/right/bottom/left`, `overflow`, and `borderWidth`. Lengths are
  numbers or percent strings. Margins accept `'auto'`.
- **`style`** is paint: `background`, `borderColor`, `opacity`, `cornerRadius`,
  `maskedCorners` (`['topLeft', 'topRight', …]`), `boxShadow`, and flat
  transforms `translateX`, `translateY`, `scale`, `rotate` (degrees).
- There is no `flexBasis`, `alignContent`, `zIndex` (later siblings draw on
  top), `display: 'none'` (render `null`), or per-side border. For a line on
  one edge use `<Divider />` from `@/ui/Divider`.
- A corner radius is one number. To round only some corners add
  `maskedCorners`.
- Shadows: use `cardShadow` and `floatingShadow` from `@/ui/shadows` as
  `style.boxShadow`. Do not write shadow objects by hand; they throw on
  Android below API 31 and those two are already guarded.
- Gradients: `style.background` can be
  `{ type: 'linear-gradient', colors: [...], start: {x, y}, end: {x, y} }`.
- Colors are CSS strings (`'#rrggbb'`, `'rgba(…)'`). An invalid color throws.
- `isUserInteractionEnabled={false}` on a view makes it and its children
  ignore touches (use it where the Expo code had `pointerEvents="none"`).

## The kit (`src/ui`)

Read the file before using a component; each is short and documented.

| Use | Instead of (Expo app) |
|---|---|
| `Text` | `Text` from `components/ui/Text`, and raw RN `Text` |
| `Pressable` | RN `Pressable` |
| `Button` | `components/ui/Button` |
| `Icon` | `Ionicons` |
| `Input`, `TextField` | RN `TextInput`, `components/ui/TextField` |
| `Scroll` | RN `ScrollView` |
| `Screen` | `components/ui/Screen` |
| `Header`, `StackScreen` | `StandardHeader`, `components/ui/StackScreen` |
| `Sheet` | `components/ui/ModalScaffold` |
| `FadeSheet`, `SheetBottom`, `useSheetBottomInset` | `components/ui/FadeSheet` |
| `Overlay` | anything that must cover the screen (RN `Modal`) |
| `Divider` | `borderBottomWidth` and friends |
| `Spinner` | `ActivityIndicator` |
| `Switch` | RN `Switch` |
| `Toast`, `showUndoToast` | `react-native-toast-message`, `showUndoToast` |
| `Avatar`, `AvatarStack` | `components/ui/Avatar` |
| `EmptyState` | `components/ui/EmptyState` |
| `AccentDot`, `PriorityDot`, `InProgressTag`, `SpaceTag` | `components/ui/Indicators` |
| `RemoteImage` | `expo-image` with a `uri` |
| `DateSpinner` | `components/DateSpinner` |
| `cardShadow`, `floatingShadow` | `shadows.card`, `shadows.floating` |

Notes that matter:

- **`Text`** takes `variant` (the type scale in `theme/tokens`), `color`,
  `font` (a name from `fonts` in the tokens, such as `"Fraunces_600SemiBold"`),
  `size`, `lineHeight`, `align`/`center`, `numberOfLines`, `uppercase`,
  `onPress`, and `layout`. Its children are joined into one string: numbers and
  template pieces are fine, but **a nested `<Text>` is not allowed**. To style
  part of a line differently, put two `Text`s side by side in a row `View`.
  There is no letter spacing, italic, underline or strikethrough.
- **`Pressable`** takes `onPress`, `onLongPress`, `disabled`, `feedback`
  (`'dim'` by default, or `'none'`), `layout`, `style`. It dims natively while
  pressed; there is no `({ pressed }) => …` style function. A pressable inside
  another pressable works: only the inner one fires.
- **`Input`** is controlled (`value`, `onChangeText`) and supports
  `placeholder`, `multiline`, `secure`, `maxLength`, `editable`, `autoFocus`
  and a ref with `focus()`, `blur()`, `clear()`. There is no keyboard type,
  return key, submit event, focus/blur event, or text color/font on inputs.
  Give it an explicit `layout` height. Emails: lowercase and trim before use,
  since auto-capitalisation cannot be turned off.
- **`Scroll`** takes `contentLayout` (padding, gap) for the scrolling content
  and `layout` for the scroll view. It has no `onScroll`, no `scrollTo`, no
  horizontal mode, and no pull-to-refresh.
- **`FadeSheet`** is the in-screen bottom sheet (`visible`, `onClose`,
  `onClosed`, `scroll`). Wrap its content in `SheetBottom` with a background
  and top `cornerRadius`.

## Long lists

For a list that can grow without bound (tasks, completed actions, members),
use NitroUI's native `List`, which recycles cells:

```tsx
import { createListDataSource, List, type ListRenderers } from 'nitro-ui-renderer'

type Rows = { task: TaskWithRefs; heading: string }

const renderers: ListRenderers<Rows> = {
  task: ({ item }) => <TaskRow task={item.data} />,
  heading: ({ item }) => <Text variant="label">{item.data}</Text>,
}

const source = useMemo(() => createListDataSource<Rows>(), [])
useEffect(() => () => source.release(), [source])
useEffect(() => {
  source.replaceData(tasks.map((task) => ({ type: 'task' as const, key: task.id, data: task })))
}, [source, tasks])

<List
  dataSource={source}
  renderers={renderers}
  estimatedItemSize={72}
  contentPadding={{ top: spacing.md, bottom: insets.bottom + spacing.xl }}
  refreshControl={{ refreshing, onRefresh, tintColor: colors.brand }}
  layout={{ flex: 1 }}
/>
```

- A row's React state belongs to the recycled cell, not the item. Keep
  per-row state in the item's `data` or in a store keyed by id.
- `renderers` must be a stable object (module scope, or `useMemo`).
- There are no section headers, sticky headers or swipe actions. Model a
  heading as its own item type.
- `List` rows cannot be dragged. A list the user reorders goes in a `Scroll`
  with `DragList` (`src/ui/DragList.tsx`); see `features/TaskReorderList.tsx`.
- `List` is the only way to get pull-to-refresh.
- Short or mixed content (forms, a detail page) goes in `Scroll`.

## Navigation

```tsx
import { useNav, useParams } from '@/nav/navigation'

const nav = useNav()
nav.push('Task', { id })        // router.push(`/task/${id}`)
nav.replace('SignUp')           // router.replace('/(auth)/sign-up')
nav.back()                      // router.back()
nav.canGoBack()
nav.home()                      // router.replace('/') from a deep screen
nav.open(href)                  // a path string from logic, e.g. `/invite/abc`

const { id } = useParams<'Task'>()   // useLocalSearchParams()
```

Route names and their parameters are in `src/nav/routes.ts`. Routes in
`sheetRoutes` there are presented as a native sheet; build those with
`<Sheet title=…>`. Pushed screens use `<StackScreen title=…>` or
`<Screen>` + `<Header>`. Every screen draws its own header.

`useFocusEffect` and `useIsFocused` come from `@react-navigation/core`.

## Touch and animation beyond the kit

```tsx
import { AnimationCurve, PanGestureRecognizer, GestureRecognizerState, type ViewRef } from 'nitro-ui-renderer'

const ref = useRef<ViewRef | null>(null)
ref.current?.animate(0.2, AnimationCurve.EaseOut, () => {
  ref.current!.opacity = 0
  ref.current!.setTranslation(0, 20, 0)
}).startAnimation()
```

- Animations are imperative, on a view ref: `animate(seconds, curve, changes)`
  and `animateSpring(seconds, damping, changes)`. Inside the closure set
  `opacity`, `setTranslation`, `setScale`, `setRotation`. There is no
  completion callback and no repeat; use a timer of the same length.
- Recognizers (`TapGestureRecognizer`, `PanGestureRecognizer`,
  `LongPressGestureRecognizer`) are created in `useMemo` and passed as
  `gestureRecognizers={[…]}`. A pan reports `translation(view)` and
  `velocity(view)`, not a touch position.
- Entering and layout animations from Reanimated have no equivalent. Leave
  them out unless the screen is wrong without them.

## Running on a Mac

`bun run mac` builds the iOS target for Mac Catalyst (Release, signed to run
locally) and opens it. The window is phone-shaped: `SceneDelegate.swift`
limits its size, because the screens are the phone layout.

- Only the Debug and Release configurations allow Mac Catalyst. Store does
  not, so the App Store archive is the iPhone app it was.
- Haptics do nothing on a Mac. There is no hover, right-click or keyboard
  shortcut handling.
- The Mac app signs in on its own: it does not share the simulator's session.

## Verified gotchas

- `clearTimeout(undefined)` throws. Guard it.
- `Text` children typed as a number (`{count}`) are fine through the kit's
  `Text`, which converts them. NitroUI's own `Text` rejects them.
- Views are not `position: relative` by accident: an absolutely positioned
  child is placed against its parent, as in React Native.
- A continuously animating view (a visible `Spinner`) stops Android's UI
  inspector from reading the screen. Do not leave one mounted at rest.
- Resetting the stack while a native sheet is open crashes on Android. Use
  `nav.reset` / `nav.home`, which dismiss sheets first.

## Rules for a port

1. Start from the original file in `../src`. Keep its behaviour, copy, data
   hooks, and the order of things on screen. Keep its comments where they
   still apply.
2. Keep the same exported names and props, so other files port against the
   same contract. Drop props that only made sense in React Native (`style`
   becomes `layout` where a caller needs it).
3. Phone layout only. Skip the `isWide` (tablet and desktop) branches and
   anything guarded by `Platform.OS === 'web'`.
4. Drop accessibility props. NitroUI 0.2.1 has none.
5. Where NitroUI cannot do something the original does (swipe actions,
   collapsing header, pull-to-refresh in a scroll view, strikethrough),
   keep the feature reachable another way if it is cheap (a button, a
   long-press), otherwise leave it out. Never invent a replacement feature.
   Say what you dropped in a comment at the top of the file.
6. Prettier style of this folder: no semicolons, single quotes, two spaces.
7. No `any`, no `@ts-ignore`. `bunx tsc --noEmit` must be clean for your files.
