import { Android, iOS, type HybridObject } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/ViewTraits'

export type KeyboardKind = 'default' | 'email' | 'number' | 'decimal' | 'phone' | 'url'
/** What a field holds, so the system and password managers can offer to fill it. */
export type ContentKind = 'none' | 'email' | 'username' | 'password' | 'newpassword' | 'onetimecode' | 'name' | 'url'
export type Capitalization = 'none' | 'sentences' | 'words' | 'characters'
export type ReturnKey = 'default' | 'done' | 'go' | 'next' | 'search' | 'send'
export type KeyboardDismiss = 'none' | 'ondrag' | 'interactive'

/**
 * Settings NitroUI 0.6.0's own views do not expose yet, applied to the
 * platform view behind a renderer view. Each call does nothing when the view
 * is not the kind it expects.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridViewTraits' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridViewTraits' } })
export declare class ViewTraits extends HybridObject {
  public constructor()

  /**
   * Keyboard, autofill and return key of a TextInput (or of the first text
   * field inside the given view). The settings are separate arguments: a
   * struct argument reached Swift with its arguments out of place and crashed.
   */
  setTextInputTraits(
    input: View,
    keyboard: KeyboardKind,
    content: ContentKind,
    capitalization: Capitalization,
    autocorrect: boolean,
    secure: boolean,
    returnKey: ReturnKey,
    blurOnSubmit: boolean,
  ): void

  /** Called when the return key is pressed in a single-line TextInput. */
  setOnSubmit(input: View, onSubmit?: () => void): void

  /** Draws a line through a Text. Call again after its text or style changes. */
  setStrikethrough(label: View, enabled: boolean): void

  /** Whether dragging a ScrollView or List puts the keyboard away. */
  setKeyboardDismiss(scroll: View, mode: KeyboardDismiss): void

  /**
   * Adds pull to refresh to a ScrollView. iOS only. `offset` moves the
   * spinner down, below a header drawn over the top of the list. `tint` is a
   * 0xRRGGBBAA colour; 0 keeps the system's.
   */
  setOnRefresh(scroll: View, offset: number, tint: number, onRefresh?: () => void): void

  /** Hides the pull-to-refresh spinner. */
  endRefreshing(scroll: View): void

  /**
   * Scrolls a ScrollView to the end of its content. NitroUI 0.6.0 has no way
   * to scroll from JavaScript; a sheet uses this to bring a field at its
   * bottom above the keyboard.
   */
  scrollToEnd(scroll: View, animated: boolean): void

  /**
   * The system text size setting as a multiplier of the default size: 1 at
   * the default, more when the user picks larger text.
   */
  fontScale(): number

  /** Called with the new multiplier when the text size setting changes. */
  setOnFontScaleChange(onChange?: (scale: number) => void): void
}
