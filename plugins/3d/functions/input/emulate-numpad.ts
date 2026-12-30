/** Numpad emulation: plain digits/dot become numpad keys. */
export function emulateNumpad(chord: string, enabled: boolean): string {
  if (!enabled) return chord;
  return chord.replace(/(^|\+)([0-9.])$/, (_match, prefix: string, key: string) =>
    key === '.' ? `${prefix}Numpad.` : `${prefix}Numpad${key}`,
  );
}
