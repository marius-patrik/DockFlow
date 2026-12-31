/** Normalise a user-typed colour-table entry to #rrggbb, or null. */
export function normalizeHexColour(value: string): string | null {
  const text = value.trim().toLowerCase();
  const short = /^#?([0-9a-f]{3})$/.exec(text);
  if (short) {
    const [r = '0', g = '0', b = '0'] = short[1] ?? '';
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const full = /^#?([0-9a-f]{6})$/.exec(text);
  return full ? `#${full[1]}` : null;
}
