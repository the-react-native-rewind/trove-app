/**
 * Re-encode a picked photo as a JPEG before upload.
 *
 * Not ported yet: this needs an image picker and resizer, which NitroUI 0.2.1
 * does not ship. Until the app-local module exists the original is returned.
 */
export async function toWebSafeJpeg(
  uri: string,
  _size?: { width?: number; height?: number },
): Promise<{ uri: string; converted: boolean }> {
  return { uri, converted: false }
}
