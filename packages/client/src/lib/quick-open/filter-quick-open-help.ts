import { QUICK_OPEN_PREFIXES, type QuickOpenPrefix } from './quick-open-prefixes';

/**
 * The `?` help list: every prefix entry for an empty query, narrowed
 * by case-insensitive substring over prefix, label and detail as the
 * user keeps typing (`?sym` keeps the `@` entry). Catalogue order is
 * preserved so the list never reshuffles under the cursor.
 */
export function filterQuickOpenHelp(query: string): QuickOpenPrefix[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...QUICK_OPEN_PREFIXES];
  return QUICK_OPEN_PREFIXES.filter(
    (entry) =>
      entry.prefix.toLowerCase().includes(needle) ||
      entry.label.toLowerCase().includes(needle) ||
      entry.detail.toLowerCase().includes(needle),
  );
}
