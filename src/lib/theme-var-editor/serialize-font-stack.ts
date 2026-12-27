const GENERIC = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-sans-system',
  'ui-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
  'emoji',
  'fangsong',
]);

/** Serialise a font stack, quoting multi-word families that need it. */
export function serializeFontStack(families: string[]): string {
  return families
    .map((family) => family.trim())
    .filter(Boolean)
    .map((family) => {
      if (family.startsWith('"') || family.startsWith("'")) return family;
      if (GENERIC.has(family) || !/\s/.test(family)) return family;
      return `"${family}"`;
    })
    .join(', ');
}
