# Comparing the two apps

## Reproduce the same behavior

Use the same account state, feature flags, server data and route in both builds. Reset mutable fixtures between runs, or seed equivalent accounts. Drive the normal UI, including loading, content, empty and error states that the source actually implements. When the test backend lacks a service, capture what the original does there. If a contract fixture is available, run both clients against it and label exactly what it exercises. Keep live integration open until it has been exercised.

For example, to port Home with account-ordered feed tabs, seed the same pins including Discover. Compare labels, order and initial selection. Tap and swipe to Discover, reorder the pins, then reopen Home and check the remembered selection. If Discover cannot load on the test service, report which navigation and error cases passed and leave its content case open.

For a write, read the result independently from the server, OS or persistent store. A bookmark can light up and still open the parent thread. A setting can change in memory and disappear at relaunch. For media, check picker cancellation and inspect the stored upload's dimensions, metadata or bytes when those are part of the original behavior. Exercise accessibility labels, roles, actions and focus order independently from coordinate taps.

## Compare appearance

Pair captures on the same device, OS, window size, scale, theme, locale, font scale, keyboard and system-bar settings. Keep the original frames. For exact parity, diff the full frames at native resolution and report differing pixels. Exact agreement means zero differing pixels. A crop or mask can localize a problem. Record its bounds and purpose alongside the full-frame result. Use a recording for scroll position, keyboard movement and navigation transitions that a settled screenshot misses.

## Measure source reuse and performance when relevant

- **Reuse.** Map each exercised slice back to the pinned source. Distinguish unchanged imports and files, adapted components and new host code. If reporting a percentage, name the unit, denominator and exclusions, including generated code, dependencies and partially reused functions. Route coverage and source compatibility answer different questions.
- **Performance.** Compare A (RN) with B (direct port of the same flow) before comparing B with C (an optimized port). A cache, prefetch on touch-down or a different amount of content changes the workload. Keep build mode, device, cache state, fixture and gesture fixed. Alternate repeated Release runs and retain trial counts, raw timings and spread.
- **Choose endpoints the user can see.** Measure cold launch to first responsive frame separately from content ready. For navigation, distinguish tap to first change, animation start and settled content. For a streaming thread, replay the same messages. Break down app CPU, renderer work, memory and displayed frames according to the question. A 30 fps recording resolves about 33 ms per frame. Use a physical high-refresh device and a frame trace for a 120 Hz claim. An RN dev client that downloads its bundle cannot establish a Release cold-start baseline.
