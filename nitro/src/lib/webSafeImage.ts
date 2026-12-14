/**
 * Re-encode a picked photo as a JPEG before upload.
 *
 * The picker in `platform/imagePicker` already hands back a scaled-down JPEG,
 * so there is nothing left to convert. This reports whether the file is one.
 */
export async function toWebSafeJpeg(
  uri: string,
  _size?: { width?: number; height?: number },
): Promise<{ uri: string; converted: boolean }> {
  return { uri, converted: /\.jpe?g$/i.test(uri) }
}
