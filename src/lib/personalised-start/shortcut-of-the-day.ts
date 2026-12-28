/**
 * Shortcut of the day (UX §1): one bound command per calendar day,
 * stable within the day and rotating through the whole catalogue.
 * Deterministic from the date, so every client agrees with no sync.
 */
export function shortcutOfTheDay<T extends { id: string }>(
  commands: readonly T[],
  day: string,
): T | null {
  if (commands.length === 0) return null;
  const sorted = [...commands].sort((a, b) => a.id.localeCompare(b.id));
  let hash = 0;
  for (const character of day) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return sorted[hash % sorted.length] ?? null;
}
