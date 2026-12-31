import { formatShortcutBinding } from './format-shortcut-binding';
import { DOCUMENT_SHORTCUTS, type DocumentShortcut } from './keyboard-shortcuts';
import { macBinding } from './mac-binding';

export function searchShortcuts(query: string): DocumentShortcut[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...DOCUMENT_SHORTCUTS];
  return DOCUMENT_SHORTCUTS.filter(
    (entry) =>
      entry.label.toLowerCase().includes(needle) ||
      entry.category.toLowerCase().includes(needle) ||
      entry.binding.toLowerCase().includes(needle) ||
      (entry.webBinding?.toLowerCase().includes(needle) ?? false) ||
      formatShortcutBinding(entry.binding, 'windows').toLowerCase().includes(needle) ||
      formatShortcutBinding(entry.binding, 'macos').toLowerCase().includes(needle) ||
      macBinding(formatShortcutBinding(entry.binding, 'windows')).toLowerCase().includes(needle),
  );
}
