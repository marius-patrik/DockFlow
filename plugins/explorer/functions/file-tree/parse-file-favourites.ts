import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * `explorer.favourites` setting value (JSON array of paths, stored as
 * text so it rides the general settings system): parse defensively —
 * a hand-edited or legacy value yields the valid string paths only,
 * deduped, order preserved.
 */
export function parseFileFavourites(value: unknown): string[] {
  let parsed: unknown = value;
  if (typeof value === 'string') {
    if (!value.trim()) return [];
    try {
      parsed = JSON.parse(value);
    } catch (error) {
      ignoreCaughtError(
        'parse explorer favourites',
        error,
        'a hand-edited or legacy setting value yields no favourites',
      );
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const paths: string[] = [];
  for (const item of parsed) {
    if (typeof item !== 'string' || !item || seen.has(item)) continue;
    seen.add(item);
    paths.push(item);
  }
  return paths;
}
