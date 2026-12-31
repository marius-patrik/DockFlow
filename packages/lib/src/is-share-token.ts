/** Share tokens are URL-safe random strings; anything else is not a token. */
export function isShareToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(value);
}
