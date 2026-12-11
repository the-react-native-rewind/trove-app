// Native settings NitroUI 0.6.0's own views do not expose yet: keyboard type
// and autofill on inputs, the return key, strikethrough on text, and pull to
// refresh and keyboard dismissal on scroll views. The app-local ViewTraits
// module applies them to the platform view behind a renderer view.
//
// Upstream has pull requests open for most of these (see UPSTREAM.md). When
// one lands, use the renderer's own prop and drop the call here.

import { ViewTraits } from 'app-viewtraits'

export const viewTraits = new ViewTraits()

/** The renderer view type the module's calls take. Every view ref is one. */
export type NativeViewHandle = Parameters<ViewTraits['setStrikethrough']>[0]
