// Trove's two shadows, as NitroUI box shadows.

import { Application } from 'nitro-ui-renderer'

type BoxShadow = { offsetX: number; offsetY: number; blurRadius: number; color: string }

// Android draws shadows from API 31 and throws when given one below that.
const supported = Application.supportsShadows

/** Resting cards and primary buttons. */
export const cardShadow: BoxShadow[] | undefined = supported
  ? [{ offsetX: 0, offsetY: 4, blurRadius: 12, color: 'rgba(43, 38, 32, 0.08)' }]
  : undefined

/** Sheets, menus and anything floating above the page. */
export const floatingShadow: BoxShadow[] | undefined = supported
  ? [{ offsetX: 0, offsetY: 6, blurRadius: 16, color: 'rgba(43, 38, 32, 0.18)' }]
  : undefined
