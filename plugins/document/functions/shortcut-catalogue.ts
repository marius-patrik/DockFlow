import { DOCUMENT_SHORTCUTS } from './keyboard-shortcuts';

export function shortcutCatalogue(): { total: number; byCategory: Record<string, number> } {
  const byCategory: Record<string, number> = {};
  for (const shortcut of DOCUMENT_SHORTCUTS) {
    byCategory[shortcut.category] = (byCategory[shortcut.category] ?? 0) + 1;
  }
  return { total: DOCUMENT_SHORTCUTS.length, byCategory };
}
