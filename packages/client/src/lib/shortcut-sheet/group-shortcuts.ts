import { compareLocaleText } from '@dockflow/lib/locale-text/compare-locale-text';
import { normalizeSearchText } from '@dockflow/lib/palette/normalize-search-text';

export interface ShortcutEntry {
  id: string;
  label: string;
  category: string;
  /** Current binding string, e.g. `mod+shift+k`; empty = unbound. */
  binding: string;
  /** Human label for the binding, e.g. `⇧⌘K`. */
  bindingLabel: string;
  /** True when the user overrode the default binding. */
  overridden: boolean;
}

export interface ShortcutGroup {
  category: string;
  entries: ShortcutEntry[];
}

/**
 * Group bound commands by category for the cheat sheet: unbound
 * commands are omitted, categories and entries sort alphabetically,
 * and a non-empty query filters diacritics-insensitively over label,
 * category and binding text. Empty groups drop out.
 */
export function groupShortcuts(
  entries: ShortcutEntry[],
  query = '',
  locale = 'en',
): ShortcutGroup[] {
  const needle = normalizeSearchText(query.trim());
  const byCategory = new Map<string, ShortcutEntry[]>();
  for (const entry of entries) {
    if (!entry.binding) continue;
    if (needle) {
      const haystack = normalizeSearchText(
        `${entry.label} ${entry.category} ${entry.binding} ${entry.bindingLabel}`,
      );
      if (!haystack.includes(needle)) continue;
    }
    const group = byCategory.get(entry.category) ?? [];
    group.push(entry);
    byCategory.set(entry.category, group);
  }
  return [...byCategory.entries()]
    .sort(([a], [b]) => compareLocaleText(a, b, locale))
    .map(([category, group]) => ({
      category,
      entries: group.sort((a, b) => compareLocaleText(a.label, b.label, locale)),
    }));
}
