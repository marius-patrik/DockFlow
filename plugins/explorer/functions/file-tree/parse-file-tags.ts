import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * `explorer.fileTags` setting value (JSON object path -> tag list,
 * stored as text in the general settings system): parse defensively,
 * keeping only string paths with non-empty string tags, deduped.
 */
export function parseFileTags(value: unknown): Record<string, string[]> {
  let parsed: unknown = value;
  if (typeof value === 'string') {
    if (!value.trim()) return {};
    try {
      parsed = JSON.parse(value);
    } catch (error) {
      ignoreCaughtError(
        'parse explorer file tags',
        error,
        'a hand-edited or legacy setting value yields no tags',
      );
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const tags: Record<string, string[]> = {};
  for (const [path, list] of Object.entries(parsed as Record<string, unknown>)) {
    if (!path || !Array.isArray(list)) continue;
    const clean = [
      ...new Set(
        list
          .filter((tag): tag is string => typeof tag === 'string')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ];
    if (clean.length > 0) tags[path] = clean;
  }
  return tags;
}
