/**
 * C0 control characters plus DEL, by code point — the set name and
 * filename validation rejects. A predicate over characters keeps the
 * range explicit instead of hiding it in a regex character class.
 */
export function isControlCharacter(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x20 || code === 0x7f;
}
