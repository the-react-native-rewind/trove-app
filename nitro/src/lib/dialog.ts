import { Dialog } from 'app-dialog'

/** Native confirmation dialog. Resolves to `true` when the user confirms. */
export async function confirmDialog({
  title,
  message,
  confirmLabel = 'OK',
  cancelLabel = 'Cancel',
  destructive = false,
}: {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}): Promise<boolean> {
  const pressed = await Dialog.show(title, message ?? '', [
    { text: cancelLabel, style: 'cancel' },
    { text: confirmLabel, style: destructive ? 'destructive' : 'default' },
  ])
  return pressed === 1
}

/** Native informational alert. */
export function alertDialog(title: string, message?: string): void {
  void Dialog.show(title, message ?? '', [{ text: 'OK', style: 'default' }])
}
