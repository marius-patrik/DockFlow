/** Parse the stored hidden-id list; anything malformed reads as empty. */
export function parseHiddenStatusItems(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.length > 0 && entry.length <= 128) {
      seen.add(entry);
    }
  }
  return [...seen];
}
