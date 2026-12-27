import { createContext } from 'react'

/** True for anything rendered inside a route presented as a native sheet. */
export const InSheetContext = createContext(false)

/**
 * Tells the sheet that content changed size without the sheet rendering, so
 * it measures again. A sheet cannot see its content's layout change on its own.
 */
export const SheetResizeContext = createContext<() => void>(() => {})
