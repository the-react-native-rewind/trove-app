---
name: nitro-ui-performance
description: Apply NitroUI performance best practices when building or reviewing app features, and profile slow interactions on device.
---

If implementing a feature would require a costly workaround because a NitroUI prop or API appears to be missing, follow [nitro-ui-missing-api](../nitro-ui-missing-api/SKILL.md).

## Request remote images at display size

Multiply the image's layout width and height by the screen's display scale to get the target size in pixels. For a 48 × 48 avatar on a 3× screen, request a 144 × 144 px thumbnail from the image service. If the service offers fixed sizes, choose the smallest variant that covers the target.

Set the size in the image request. The view's layout and `resizeMode` control how it draws the downloaded image. Requesting the original for a thumbnail wastes bandwidth and increases decoded image memory.

## Hold displayed photos once on Android

Android keeps a displayed image twice by default: its decoded pixels on the heap and the texture uploaded from them. On a screen that shows many photos, such as a gallery or a chat with attachments, set `androidEnableHardwareBitmap` on the `Image` views. Each decode then lives in graphics memory only, which about halves the memory of a displayed photo.

```tsx
<Image image={photo} recyclingKey={photo.url} androidEnableHardwareBitmap layout={{ width: 160, height: 200 }} />
```

The prop is off by default because it trades memory against CPU time, and the result depends on the device. Mounting 36 photos took 11% less time on a Galaxy S25 Ultra and about 4% more on a Pixel 8 and a Pixel 10 Pro. Process CPU time moved between 13% less and 9% more. Process memory dropped by 58 to 75 MiB on all three. Measure both settings in a Release build on the devices you target. Compare how long the photos take to appear, and the Native Heap and Graphics rows of `adb shell dumpsys meminfo <package>` with the photos on screen. Keep the prop where the saved memory matters more than the mount time.

Leave it off for views that native code renders into a `Bitmap` through a software canvas, for example a snapshot library that calls `View.draw`. Drawing a hardware bitmap there throws. The prop affects view-sized decodes of at least 128 × 128 px from an `ImageLoader` on Android 10 and later. `decodeSize="original"`, the `center` resize mode and already loaded `Image` objects keep their pixels on the heap. iOS ignores it.

## Draw one-line text with Core Text on iOS

On iOS, `Text` measures and draws with a `UILabel` by default. For text that stays on one line, set `numberOfLines={1}` and `iosRenderer="core-text"`. The line is shaped once with Core Text, measured from that shape, and drawn directly. Layout runs again only when the line's size changes.

```tsx
<Text fontSize={12} fontWeight="medium" numberOfLines={1} iosRenderer="core-text">
  {price.toFixed(2)}
</Text>
```

Apply it to every `Text` that never wraps. It matters most where text changes often or many labels are visible, such as prices, counters, timers, and list rows. `core-text` accepts the same props as the default renderer and requires `numberOfLines={1}`. Android ignores the prop.

The drawn line keeps a full-color bitmap, where the default label keeps a smaller single-channel one. That costs about 30 KB more memory for each small text on screen, or about 25 MB for 800 of them. Check the memory footprint before switching a screen that shows hundreds of labels at once.

Development builds on iOS log a `[Text]` warning that names each component whose `Text` could switch. For text that has to wrap, set `iosRenderer="label"` to keep the default renderer and silence the warning.

## Keep list rows cheap to bind and draw

On iOS, binding a recycled cell calls its React row renderer synchronously on the main thread. A fast fling can expose several new items in one frame. At 120 Hz the entire frame has about 8.3 ms for binding, layout, and display work. Reuse date and number formatters, prepare expensive derived values when their inputs change, and build menus when the user opens them. A memoized row still has to render when the cell receives a different item.

Avoid repeated image masks in visible rows when a single image can draw the same result. For a single-color icon, use `<Image image={icon} style={{ tintColor: color }} />`. A `MaskedView` with an image mask and a colored child asks Core Animation to composite that subtree. The cost can repeat for every visible badge, even when scrolling requires little JavaScript work.

## Share outset shadow masks on Android

The default Android outset box-shadow renderer shares bilinearly filtered alpha masks between views in the same window. Cards with matching shadow geometry can reuse a mask across sizes and colors. If a rotated or scaled view needs the previous appearance, set `style.androidBoxShadowRenderer: 'renderEffect'` on that view. With the override, each blurred shadow gets its own blur effect. Check the memory and frame cost before applying it to many repeated views.

## Profile the app

Capture a baseline for one repeatable interaction on the target device. After a change, repeat the interaction with the same device, build configuration, and data so the measurements are comparable.

### Investigate iOS scroll hitches in Instruments

1. Record a Release build on a physical iPhone with **Animation Hitches**. Use rows with representative badges, images, and overlays. Repeat the same flings from the same position. In **Display**, find a frame held across several refresh intervals while the list was moving. Select that interval and check the main thread in **Time Profiler** for cell binding, React rendering, and layout.
2. Inspect **Renders** and **GPU** over the same interval. Offscreen passes draw intermediate textures before compositing the display and can push a frame past its deadline. If the Renders track has few entries during the fling, add **Core Animation Server** and record again. Inspect **Render Passes** for the built-in display. For a scriptable per-render count, export the recorded table with the following command.

   ```sh
   xcrun xctrace export --input Scroll.trace \
     --xpath '/trace-toc/run[@number="1"]/data/table[@schema="coreanimation-server-interval"]' \
     --output renders.xml
   ```

3. Use Xcode’s **Debug View Hierarchy** on the same screen. Select **Show Layers** and **Show Optimization Opportunities**, then inspect the offscreen count and flags on suspect layers. Check image or shape masks (`MaskedView`, `CALayer.mask`), shadows that follow an image’s alpha (`filter` with `dropShadow`) or a layer with no explicit `shadowPath`, and rounded clips around overlapping children. Also inspect `UIVisualEffectView` blur or glass, translucent navigation controls, and the scroll-edge effect above or below the list. A simple corner radius or a shadow with a known outline can take a cheaper path. [Apple’s render-phase walkthrough](https://developer.apple.com/videos/play/tech-talks/10857/)
4. Isolate one effect while preserving row geometry, then restore it and repeat the gesture. Compare the distribution of passes per render **and** displayed frame durations during motion. The pass count covers the whole display. A repeatable drop attributes work to that effect. Fewer long frames in comparable runs are the evidence that scrolling improved.
