/** Codec handed to scramjet (interface.codecEncode/codecDecode). */
export function browserCodecEncode(url: string): string {
  return encodeURIComponent(url);
}
