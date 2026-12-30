const decoder = new TextDecoder();

/** Decode UTF-8 bytes to text. */
export function decodeUtf8(bytes: Uint8Array): string {
  return decoder.decode(bytes);
}
