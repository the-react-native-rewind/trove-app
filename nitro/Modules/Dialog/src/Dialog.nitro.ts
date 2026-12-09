import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Dialog'

export type DialogButtonStyle = 'default' | 'cancel' | 'destructive'

export interface DialogButton {
  text: string
  style: DialogButtonStyle
}

/** Native alert dialogs: UIAlertController on iOS, AlertDialog on Android. */
@iOS({ language: 'swift', implementation: { className: 'HybridDialog' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridDialog' } })
export declare class Dialog extends HybridObject {
  /**
   * Shows an alert and resolves with the index of the button pressed, or -1
   * when it was dismissed another way. Android shows at most three buttons.
   */
  static show(title: string, message: string, buttons: DialogButton[]): Promise<number>
}
