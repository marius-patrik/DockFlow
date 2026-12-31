/** True when two lines differ only in whitespace (or not at all). */
export function isWhitespaceOnlyChange(before: string, after: string): boolean {
  return before.replace(/\s+/g, '') === after.replace(/\s+/g, '');
}
