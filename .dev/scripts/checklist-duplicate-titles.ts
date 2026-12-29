/** Duplicate checklist items hide real remaining work: a stale open copy
 * of an already-checked item (left by union merges) inflates the open
 * count and reads as not done. Items are keyed by their first eight
 * words, which catches fused fragments whose tail was overwritten. */
export function checklistDuplicateTitles(text: string): string[] {
  const seen = new Map<string, number>();
  for (const match of text.matchAll(/^- \[[ x]\] (?:\*\*P\d\*\* )?(.+)$/gm)) {
    const words = (match[1] ?? '').toLowerCase().match(/[a-z0-9']+/g) ?? [];
    const key = words.slice(0, 8).join(' ');
    if (key) seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return [...seen.entries()].filter(([, count]) => count > 1).map(([key]) => key);
}
