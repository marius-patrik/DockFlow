/**
 * Status-bar item visibility (VS Code parity slice 6 remainder, general
 * customisation): the `general.hiddenStatusItems` setting holds the ids
 * the user toggled off from the status bar's right-click menu. Ids are
 * shell-element ids (git-status, problems-status, …) and panel status
 * contribution ids (editor.cursor, editor.language, …) in one namespace;
 * hiding is data, so every profile gets the same toggles and the choice
 * persists localStorage + Postgres per account like every setting.
 */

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

export function isStatusItemVisible(hidden: readonly string[], id: string): boolean {
  return !hidden.includes(id);
}

/** Toggle one id; returns a new list (input never mutated). */
export function toggleHiddenStatusItem(hidden: readonly string[], id: string): string[] {
  return hidden.includes(id) ? hidden.filter((entry) => entry !== id) : [...hidden, id];
}

/** Drop hidden items from a contribution list, preserving order. */
export function visibleStatusItems<T extends { id: string }>(
  items: readonly T[],
  hidden: readonly string[],
): T[] {
  return items.filter((item) => isStatusItemVisible(hidden, item.id));
}
