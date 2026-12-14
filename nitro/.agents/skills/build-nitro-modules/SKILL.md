---
name: build-nitro-modules
description: Builds and designs Nitro v1 modules in NitroUI with Nitrogen, HybridObject TypeScript specs, generated native implementations, zero-copy and native-state APIs, Swift/Kotlin/C++ bindings, and testing. Use when creating a Nitro Module, adding or reviewing HybridObjects, designing Nitro-specific public APIs, or implementing native functionality. Pair with api-design for general library API shape.
license: MIT
metadata:
  author: margelo
  tags: nitro-modules, nitrogen, hybrid-object, api-design, swift, kotlin, c++, native-modules, codegen
---

# Build Nitro Modules

## Overview

End-to-end skill for building a Nitro v1 module in NitroUI: TypeScript HybridObject spec authoring, native code generation, and platform implementation (C++/Swift/Kotlin). Scaffold the module with [nitro-ui-native-code](../nitro-ui-native-code/SKILL.md) first.

Nitro Modules use a codegen pipeline (`nitrogen`) that reads `.nitro.ts` spec files and generates native C++/Swift/Kotlin boilerplate. You then fill in the implementation. This is fundamentally different from old-style turbo modules.

Generated files under `nitrogen/generated/` are outputs. Change the `.nitro.ts` spec or native implementation source, then run `bun run nitro-ui prepare` instead of manually editing generated files.

## Pair With API Design

Use `api-design` first when shaping the public TypeScript, JavaScript, React, or NitroUI API. This skill adds the Nitro-specific constraints: HybridObject state, generated specs, native resource ownership, zero-copy data, threading, platform implementation, codegen, and real-device validation.

Let `api-design` own general public API rules and API freshness checks. In this skill, only add Nitro-specific freshness checks for mobile toolchain and generated-template decisions: verify current Nitro, NitroUI, Gradle, Xcode, Swift, Kotlin, NDK, and package-tooling docs/source before choosing versions, config fields, or native implementation details. For Nitro, check the docs in the `docs/` folder of the [`v1` branch](https://github.com/margelo/nitro/tree/v1/docs) and the `nitro-core` version the SDK pins.

If the user is building a JS-only React or NitroUI library, do not apply this skill unless Nitro, HybridObjects, native modules, codegen, C++/Swift/Kotlin bindings, or `nitro-core` are part of the task.

Pair with `swift` when implementing or reviewing Swift-backed HybridObjects, AVFoundation/session code, DispatchQueue usage, Swift concurrency, or thread-affine Swift state. Pair with `kotlin` when implementing or reviewing Kotlin-backed HybridObjects, Android threading, coroutines, Kotlin nullability, sealed result models, or Android service access. Pair with `cpp` when implementing or reviewing C++-backed HybridObjects, shared native engines, CMake, RAII ownership, or generated C++ spec bindings.

## Nitro API Design Rules

- Prefer Nitro Modules over TurboModules or handwritten JSI for native module work. Nitro is usually faster and safer because it avoids many raw JSI lifetime, threading, and runtime-destruction hazards. Use raw JSI only when Nitro's Raw JSI Methods are required.
- Make methods and properties that need no instance state `static`, such as `static getDeviceUUID(): string`. Static calls skip looking up, type-checking and retaining the native object behind `this`. Keep instance members for objects that own state, such as an open database connection or a configured decoder.
- Declare a `constructor(...)` only when JS should create instances with `new`. Constructors can take arguments, such as `constructor(bytes: ArrayBuffer)`. Public constructors, static methods and static properties require a concrete `implementation` in the platform decorators.
- Use HybridObjects for native state: native resources, prewarmed engines, files, images, databases, sensor sessions, streams, and other stateful objects.
- If native setup is required, make the factory method async and resolve with a ready HybridObject, such as `static createCameraSession(...): Promise<CameraSession>`.
- One JS-facing HybridObject spec can have multiple native concrete classes implementing the generated spec. Use this to hide backend strategies behind one TypeScript type, for example `CameraVideoOutput` backed by either a movie-file output or a video-data-output plus asset writer. Declare that spec with `allowMultipleImplementations: true` and no `implementation`; it cannot have a public constructor or static members. A HybridObject with a concrete implementation chooses the native class and returns the shared spec type.
- Name each HybridObject class after its product/domain noun, such as `ImageLoader` with `static loadImageFromFile(path: string): Image`. Callers import the generated class and call it directly: `ImageLoader.loadImageFromFile(path)` or `new Math()`.
- Keep each HybridObject scoped to one purpose or lifecycle.
- Do not choose HybridObject boundaries only by domain noun. A one-shot command, an app-owned live session, a native view, and a long-lived engine are different contracts even when they belong to the same feature area.
- Split returned HybridObjects by stable semantic capability when their options, results, lifecycle, or future platform support differ. For example, a root `DataScannerFactory` can expose `createBarcodeScanner()` and `createTextScanner()` instead of one broad scanner whose text fields are nullable because Android currently supports only barcodes.
- It is valid for a factory to report `isTextScannerAvailable: false` or reject `createTextScanner()` on platforms that do not support that capability today. Future platform support should fill in the existing capability and flip availability to true, not require redesigning a fat HybridObject.
- Platform-specific capabilities can still be first-class HybridObjects when the concept is stable. For example, an iOS-only `CameraObjectOutput` can extend a shared `CameraOutput`, be declared with only `@iOS(...)`, and reject at `createObjectOutput(...)` on Android instead of adding object-scanning nullable fields to every output.
- Use factory methods to separate workflows and make returned HybridObjects stronger. If `createLiveScanner()` returns a live scanner session, baseline session operations that the implementation controls should be guaranteed by that type. Backends that cannot provide the live workflow should fail creation or return a narrower object, not force the live object to expose dead methods, nullable baseline properties, or repeated `can*` checks.
- Return configured handles to avoid stale state. If `configure(...)` binds a device, output, stream, or native graph, return a new HybridObject handle for commands that only make sense for that configured resource. For example, a `CameraSession.configure(...)` method should return `CameraController` handles for `setZoom(...)` and `focusTo(...)` instead of putting those methods on `CameraSession` with implicit "current device" state.
- Reconfiguration should replace or invalidate handles whose native target changed. Do not keep commands on a broad parent HybridObject when the command target depends on the last successful configuration.
- For native negotiation, model requested intent separately from resolved state. Use ranked constraints or preferences as input, then return or emit a resolved config HybridObject/struct that describes what the session actually selected. Provide an explicit resolver method when callers need to preview the result without creating or starting the native session.
- Use capability fields for workflow discovery, optional preferences, and genuinely variable support. Do not use capabilities to paper over an oversized HybridObject whose methods are unsupported during normal use on a supported backend.
- Treat HybridObjects as primary API objects. Each primary HybridObject gets its own `.nitro.ts` file, which declares the class and contains `export * from '#nitro/ClassName'`.
- Keep an inheritance family in one `.nitro.ts` file only when the file is named after the base HybridObject and child HybridObjects add few or no members, such as `ScannedCode`, `ScannedBarcode`, and `ScannedQRCode` in `ScannedCode.nitro.ts`.
- Nitrogen supports both numeric TypeScript enums and named string-literal unions. Prefer numeric enums for new APIs that pass a fixed set of values across JSI. Export the enum as a value so callers can pass a member directly. Nitrogen generates the JSI converter, and numeric inputs avoid UTF-8 conversion and string hashing.
- Put named codegen types in their own `.ts` files, including enums, named string-literal unions, structs/interfaces, option objects, event objects, callback option structs, and helper types. Nitro needs names for generated native structs and enum-like values. Import them into `.nitro.ts` specs and re-export public types from `src/index.ts`.
- Inline simple function callbacks in method signatures, for example `addErrorListener(listener: (error: Error) => void): ListenerSubscription`. Do not create one-off aliases such as `ScannerErrorListener` unless the function type is reused as a public concept across multiple APIs.
- Group multiple helper types in one file only when they form one tightly coupled logical construct, such as `DynamicRange` plus the literal unions that define it.
- Use HybridObject inheritance for shared native state plus specialized result shapes. Put shared properties such as IDs, bounds, raw values, formats, and value types on the base object instead of repeating them on every subtype.
- A base spec that other specs extend sets `allowInheritance: true` and `allowMultipleImplementations: true` in its platform decorators, omits `implementation`, and declares only instance members. `allowInheritance` is `false` by default, which speeds up calls, so enable it only on bases.
- Use HybridObject inheritance for heterogeneous native result families. Example: `ScannedItem` owns common state and methods, while `ScannedBarcode`, `ScannedQRCode`, and `ScannedFace` extend it with specialized properties. APIs can return `ScannedItem[]`; JS narrows by a discriminator property, and native code can accept the generated base spec when it only needs common behavior.
- Do not model state families as one Nitro struct or HybridObject with every subtype field nullable. Use HybridObject inheritance, discriminated unions, or platform protocol/interface conformance so relationships such as `barcode` plus `barcodeType` are compile-time safe.
- Treat public Nitro HybridObjects as the imperative API. Export the generated Nitro API 1:1 when it is intended for users; do not add JS wrappers that pre-parse values, translate strings/enums, reshape options, inject hidden defaults, or call a different internal method shape than the `.nitro.ts` spec exposes.
- JS/TS layers are appropriate for intentionally higher-level APIs such as React hooks, React components, UI composition helpers, or when the HybridObject is only an internal implementation detail and does not match the user-facing mental model. In those cases, keep the boundary explicit: the wrapper is the public API and the Nitro object is internal.
- When one native class implements a spec, name it as the concrete `implementation` in each platform decorator. Calls through a concrete implementation are faster. Use `allowMultipleImplementations: true` only when several native classes implement the same spec.
- For native extension points, pair a JS-facing base HybridObject spec with a public native protocol/interface. The base spec lets JS pass the object through typed APIs; the native protocol/interface exposes platform-specific handles and behavior for first-party and third-party native code.
- Declare that protocol/interface in the platform decorators with `protocolConformances: [{ protocol: 'NativeImage' }]` in `@iOS(...)` and `implementedInterfaces: [{ interface: 'NativeImage', package: '...' }]` in `@Android(...)`. Every generated spec then conforms to it, so native code accepting the base spec uses its native members without downcasting. This keeps JS portable while native integrations stay strongly typed.
- Use Nitro structs for domain shapes, option groups, and same-type parameter clusters. Do not wrap unrelated hot-path values in a struct only to reduce argument count; Nitro eagerly converts structs, so unnecessary wrappers can be slower than explicit parameters.
- Remember that TypeScript optional fields become native optionals (`T?` / `std::optional<T>`) in generated Swift, Kotlin, and C++. Use optional Nitro fields only when absence is part of the intended public/native contract, not because a JS wrapper will translate them away.
- Prefer the Nitro method's generated structs to be the real public input shape. If defaults or resolved options are needed, model them explicitly in the spec/native implementation or provide a deliberately higher-level API above an internal HybridObject; do not add a casual JS normalization layer over a public HybridObject.
- Do not model high-volume native results, parsed payloads, images, buffers, or objects with many optional expensive fields as flat structs. Nitro structs are eagerly converted, so prefer stateful HybridObjects with lazy properties or methods for data the caller may never read.
- Decide explicitly whether each result should be a Nitro struct or HybridObject. A small immutable result with cheap scalar fields can be a struct. Use a HybridObject when the result owns native state, may expose lazy expensive data, needs zero-copy binary access, or is likely to grow behavior/methods.
- Use `ArrayBuffer` for small or truly zero-copy native data access. For large media, photos, scans, model outputs, or byte payloads, return a HybridObject and expose lazy methods such as `toArrayBuffer()`, `toBase64()`, or `saveToTemporaryFile()` instead of eagerly converting bytes into JS.
- Do not choose `ArrayBuffer` only because it is zero-copy. Use `string` for decoded text payloads and `ArrayBuffer` for raw bytes, binary payloads, media, or opaque data where byte-level access is the API contract.
- Keep raw native state behind HybridObjects when conversion cost matters. For example, a native barcode/photo/result object can expose `rawValue`, `bounds`, `format`, or byte data lazily instead of converting every field for every detection.
- For repeated events, prefer `addOn...Listener(callback): ListenerSubscription` and let each subscription own its cleanup. This avoids one caller replacing another caller's callback through shared object state.
- Listener subscriptions should be flat structs with a `remove: () => void` function field, not HybridObjects, unless they expose native state beyond cleanup. Call sites still use `subscription.remove()`.
- Listener cleanup should stop future emissions. It does not need to cancel a callback already selected by an in-flight native event snapshot, so do not add locks or complex subscription state only for that guarantee.
- Do not lock listener add, remove, and callback invocation as a default implementation pattern. Prefer one owner thread/queue or immutable snapshots; add a lock only for a proven shared mutable race that cannot be removed by ownership.
- Use a `setOn...(callback | undefined)`-style API only for single hot-path callbacks owned by an object, where replacing or removing the callback is the natural operation. The `set` verb and docs must make the replacement semantics clear.
- If the native API exposes only one delegate/callback but the JS API is a repeated event, prefer multiplexing internally and exposing additive listeners unless doing so would be unsafe or too expensive for the hot path.
- Mark a callback `Inline<(...) => ...>` when native code calls it only during the current native call, such as `forEachRow(callback: Inline<(row: Row) => void>): void`. If native code needs to keep the callback or call it from another thread, use a regular callback; calling `escape()` on an `Inline` callback every time loses the optimization.
- For native views, follow [nitro-ui-native-code](../nitro-ui-native-code/SKILL.md). NitroUI views extend the renderer's native `View` spec and register through the renderer.
- Layer hooks and React components over the imperative core; do not make hooks the only API.
- Keep Nitro specs explicit. Put defaults, presets, and convenience adapters in hooks or utilities when that avoids optional native branches.
- Capability objects: expose readonly native state and support checks.
- Lifecycle objects: expose `dispose()`, `isValid`, `memorySize`, and cheap observed state when they own native buffers or resources.
- Provide sync and async variants only when both are genuinely useful, for example a blocking conversion and an async conversion.
- Use named option structs for one-shot operations that bundle progress callbacks, such as capture or recording options.
- Use package and folder structure as namespace. Add prefixes only when the unprefixed type name is ambiguous at package-root import sites.
- Follow `api-design` for naming, platform abstraction, sync/async boundaries, listener cleanup, errors, variants, TypeScript facades, and JSDoc contracts.

## Nitro Native Implementation Rules

- Check the toolchain the SDK requires before debugging weird build failures. The installed `nitro-ui-cli` README lists the Xcode, iOS, JDK, Android SDK, NDK and CMake versions, and the SDK pins `nitro-core`. Nitro v1 itself requires iOS 16 or newer and Swift 6.4 or newer.
- Every native HybridObject implementation must implement or inherit from the generated `Hybrid*Spec` for that platform. Never implement a standalone native class and expect Nitro to discover it.
- Make native implementation classes `final` by default unless inheritance is genuinely required. This is especially true for Swift and Kotlin HybridObjects.
- Keep exactly one top-level native implementation type per file. A `Hybrid*Factory.swift`/`.kt` file contains the `Hybrid*Factory` type and no other structs/classes/enums/interfaces/protocols. Helper sessions, coordinators, delegates, option adapters, and platform wrappers go in their own files.
- Do not nest helper types inside the primary type to avoid file splitting. Give helper types their own named files.
- Treat native filenames as scope contracts. A file named after a HybridObject should focus on that HybridObject's implementation, not collect extension methods/properties, platform helpers, converters, delegates, protocols, or reusable utilities.
- Use line count as a review signal for native files: below roughly 300 lines is usually acceptable only after the one-type-per-file and no-helpers-in-factory rules are satisfied. If the size comes from helpers that could be named separately, split the file.
- Put native conversion helpers on the smallest meaningful type. If a native conversion only reads one generated struct or enum, put it on that type even when it returns multiple native values. Keep collection composition at the call site unless the collection conversion adds real behavior such as deduplication, validation, nonempty checks, batching, or error aggregation.
- Never put domain conversions on broad native/common receivers such as Kotlin `Int` or Swift `Int`. Use the domain type's companion, static factory, or initializer direction instead, such as `BarcodeFormat.Companion.fromFormat(format: Int)` or `BarcodeFormat.from(format:)`.
- Put every Kotlin extension `fun`/`val`/`var` and Swift extension method/property in a separate named extension/converter file with internal/package visibility where possible. Use `Type+operation.kt` names such as `BarcodeFormat+fromMLKitBarcodeFormat.kt` for Kotlin converters. There is no private/tiny/same-file exception for `Hybrid*` files or other implementation files; this keeps code splitting, maintainability, and future review diffs clean.
- A `Hybrid*Factory.kt` or `Hybrid*.swift` file must not contain barcode-format mappings, companion extensions, platform conversion utilities, or other extensions below the implementation.
- Keep `Hybrid*Factory` files as orchestration only: resolve generated options, call validation/preflight helpers, create/start the native session or platform API, and return/reject the Promise. Do not define session/coordinator/delegate classes, native option adapter structs/classes, presenter lookup helpers, builder/config adapters, barcode mappings, permission switches, Info.plist/manifest checks, or capability checks in factory files.
- Split native conversions into one focused extension file per source/target conversion, such as `Barcode+toScannedCode.kt`, `TargetBarcodeFormat+toMLKitFormat.kt`, and `BarcodeFormat+fromMLKitBarcodeFormat.kt`. Do not hide a trivial `map { it.toX() }` behind a concrete collection extension like `Array<TargetBarcodeFormat>.toMLKitFormats()`.
- Extract platform preflight checks out of `Hybrid*` factories and implementation methods. Authorization-status switches, Info.plist/manifest key validation, permission checks, hardware capability checks, and service availability checks belong in focused helper/extension files; the HybridObject call site should read as a short guard or one-line `try`/`check` call.
- Do not replace inline preflight code with a broad `Utils` file. Use small named files such as `Bundle+CameraUsageDescription.swift`, `AVCaptureDevice+CameraAuthorization.swift`, or a focused Android permission/capability helper.
- In Kotlin, annotate Android platform `Int` constants when the platform exposes a matching annotation or `@IntDef`, such as CameraX flash/capture/mirror mode annotations. Place the annotation according to its target on the function, return value, or parameter; verify whether it is a Java or Kotlin annotation before choosing the syntax.
- When converting from an Android annotated `Int`, annotate the `format: Int` parameter on the domain factory/companion function when supported; this gives better IDE and lint feedback than a bare `Int`.
- Validate invalid inputs and required unsupported behavior early. Do not reject cross-platform configuration just because the current native backend ignores an optional preference. If the operation still does its core job, ignore or degrade the preference and report support through capabilities or resolved state.
- Do not silently swallow real failures. Throw, reject a Promise, or emit through an explicit error callback/listener when the requested outcome cannot be delivered.
- Prefer Nitro/runtime errors or language-native exceptions that surface cleanly to JS. Avoid Objective-C-style `NSError` public paths unless the generated API specifically requires it.
- Do not add empty iOS bridging headers such as `Bridge.h` to Nitro Modules. Nitro generates the Swift/C++ bridge it needs. Add Objective-C/Objective-C++ headers only when real handwritten Objective-C code requires them.
- Keep Nitro methods synchronous only for quick, deterministic, local work such as cheap object creation, cached metadata, or pure transforms. If the implementation is complex, heavy, fallible over time, native-async already, or crosses a thread/process boundary, make the Nitro API return `Promise<T>`.
- Use the native Promise helper that matches the platform threading model. In Swift, methods return `any Promise<T>`; prefer `.parallel(queue) { ... }` for DispatchQueue-owned work such as AVFoundation/session queues, and use `.async { ... }` only when wrapping Swift `async`/`await` or Task-based APIs end to end. In Kotlin, use `Promise.parallel(executor)` for blocking work and `Promise.async(scope)` for suspending functions. For UIKit/VisionKit main-thread callback APIs, prefer a manual Promise with direct `DispatchQueue.main.async` at the Nitro entry/callback boundary; do not use `Task { @MainActor in ... }` as a generic main-thread hop.
- Avoid main/UI threads unless the native API requires them. Keep main-thread sections limited to UI/presentation/view mutation and run parsing, conversion, I/O, session negotiation, and CPU work on an owned queue/dispatcher/executor or native async API.
- Avoid manually creating or passing around `Promise<T>` instances. Prefer `.async`, `.parallel`, `.resolved(with:)`, and `.rejected(with:)` in Swift, and `Promise.async`, `Promise.parallel`, `Promise.resolved`, and `Promise.rejected` in Kotlin, because they complete exactly once through structured control flow. A manual Promise is only justified when bridging a native completion/delegate/callback API that cannot use the helpers; keep it in the smallest scope, do not pass it through arbitrary helpers, and guarantee every path resolves or rejects exactly once.
- Before writing a manual Promise for callback/listener APIs, look for or add a general suspend/async adapter in a focused extension file. On Android, wrap Google `Task<T>` once as `Task+await.kt` with `suspendCancellableCoroutine`, then use `return Promise.async(scope) { task.await() }` in the HybridObject method.
- Do not hand-wire `addOnSuccessListener`/`addOnFailureListener`/`addOnCanceledListener` inside `Hybrid*` methods when a reusable callback-to-suspend adapter can express the API once.
- Never hide a thread hop behind a generated property getter or setter. If native state can only be read or changed on a specific queue/thread, expose an async method, listener/event, or explicit lifecycle operation instead.
- Avoid chains of `Task`, `DispatchQueue`, coroutine dispatcher, executor, and JS/Nitro runtime hops inside one operation. Pick a native owner queue/thread/dispatcher for each HybridObject or session and cross into it once at the Promise, lifecycle, or callback boundary. Repeated hops are a sign the HybridObject boundaries or lifecycle handles are wrong.
- Never fix Nitro lifecycle, readiness, or race bugs with `setTimeout`, sleeps, artificial delays, extra thread hops, or calling native methods twice. Model readiness with a Promise, listener/event, returned configured HybridObject, explicit state transition, or native completion callback. Use retries only for external hardware, OS service, remote service, or network uncertainty, with bounded/cancellable/idempotent behavior.
- Implement `memorySize` for HybridObjects that own native resources or large allocations so the JS VM can collect them under memory pressure.
- Mix C++ HybridObjects with Swift/Kotlin HybridObjects in one library. Use C++ for shared or hot code, such as OpenCV/frame processing/storage engines, and Swift/Kotlin for platform services, permissions, file paths, camera/session APIs, and OS integration.
- C++ HybridObjects can accept Swift/Kotlin-implemented HybridObjects and call their generated C++ spec API. Example: a C++ `StorageFactory` can accept a Swift/Kotlin `PlatformContext` and call `getTemporaryDirectory()` or `writeFile(...)` through the generated C++ interface. C++ can access only the public spec API, not private Swift/Kotlin fields.
- Do not rely on Swift/Kotlin calling into C++-implemented HybridObjects unless current Nitrogen support has been verified for that direction.

## Nitro Testing Rules

- Prefer behavior tests over type-shape tests. Nitrogen already enforces specs at compile time, so tests should cover real feature behavior, inputs, settings, failure paths, and order-of-execution cases.
- For native-heavy libraries, prefer real-device or CI device-farm coverage for the API surface that depends on hardware or OS behavior.

## Quick Reference

### Minimum HybridObject Spec (`src/Calculator.nitro.ts`)

```typescript
import { type HybridObject, iOS, Android } from 'nitro-core'

@iOS({ language: 'swift', implementation: { className: 'HybridCalculator' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridCalculator' } })
export declare class Calculator extends HybridObject {
  static add(a: number, b: number): number
}
export * from '#nitro/Calculator'
```

### Swift and Kotlin implementations

```swift
import NitroModules

final class HybridCalculator: HybridCalculatorSpec {
  static func add(a: Double, b: Double) -> Double {
    return a + b
  }
}
```

```kotlin
class HybridCalculator : HybridCalculatorSpec() {
  companion object : HybridCalculatorSpec.Companion {
    override fun add(a: Double, b: Double): Double = a + b
  }
}
```

Static members live on the Swift type and on the Kotlin `companion object`. Inspect the generated spec after running `bun run nitro-ui prepare` for the exact signatures.

### Exports and usage (`src/index.ts`)

```typescript
export { Calculator } from './Calculator.nitro'
```

```typescript
import { Calculator } from 'app-calculator'

const sum = Calculator.add(2, 3)
```

Package entry points such as `src/index.ts`, `index.ts`, `index.js`, and `index.tsx` must stay barrels. They may contain direct re-exports, but no actual implementation logic, functions, classes, hooks, components, branching, side effects, or helper definitions. Move real definitions to focused files and re-export them.

For JS/TS source in Nitro packages, keep absence and mutation explicit: never use `void 0` instead of `undefined`, and never use logical assignment operators such as `??=`, `||=`, or `&&=`. Prefer an explicit `if` block or direct assignment that makes fallback behavior visible.

## References

| File | Description |
|------|-------------|
| [spec-hybrid-object.md][spec-hybrid-object] | Writing `*.nitro.ts` specs and exporting HybridObjects |
| [native-implement-cpp.md][native-implement-cpp] | Implementing HybridObjects in C++ |
| [native-implement-kotlin.md][native-implement-kotlin] | Implementing HybridObjects in Kotlin (Android) |
| [native-implement-swift.md][native-implement-swift] | Implementing HybridObjects in Swift (iOS) |

## Problem → Skill Mapping

| Problem | Reference | Action |
|---------|-----------|--------|
| Need to design the public API first | `api-design` + this SKILL.md | Shape the TS/React API, then apply Nitro constraints |
| Need latest general APIs | `api-design` | Check official docs, release notes, source repos, package metadata, or `llms-full.txt` before deciding |
| Unsure static module vs instance API | This SKILL.md | Use `static` for stateless calls; prefer HybridObject instances for native state, resources, prewarming, and zero-copy data |
| Don't know where to start | [nitro-ui-native-code](../nitro-ui-native-code/SKILL.md) | Scaffold with `bun run nitro-ui module` |
| Spec file syntax error | [spec-hybrid-object.md][spec-hybrid-object] | Fix the `*.nitro.ts` class |
| Need a native view component | [nitro-ui-native-code](../nitro-ui-native-code/SKILL.md) | Extend the renderer's native `View` spec and register it |
| Nitrogen generates no files | [spec-hybrid-object.md][spec-hybrid-object] | Verify the spec file extension and run `bun run nitro-ui prepare` |
| C++ types unclear | [native-implement-cpp.md][native-implement-cpp] | Follow type reference links to canonical examples |
| Kotlin compilation error | [native-implement-kotlin.md][native-implement-kotlin] | Check annotations and `override` modifiers |
| Swift compilation error | [native-implement-swift.md][native-implement-swift] | Check class inheritance and property signatures |
| Native code downcasts the same HybridObject repeatedly | This SKILL.md | Declare `protocolConformances` / `implementedInterfaces` |

[spec-hybrid-object]: references/spec-hybrid-object.md
[native-implement-cpp]: references/native-implement-cpp.md
[native-implement-kotlin]: references/native-implement-kotlin.md
[native-implement-swift]: references/native-implement-swift.md
