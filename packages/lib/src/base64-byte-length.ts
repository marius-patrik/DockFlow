/** Decoded byte length of a base64 string, without decoding it. */
export function base64ByteLength(dataBase64: string): number {
  const padding = dataBase64.endsWith('==') ? 2 : dataBase64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor(dataBase64.length / 4) * 3 - padding);
}
