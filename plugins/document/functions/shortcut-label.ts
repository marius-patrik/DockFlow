import type { ShortcutLocale } from './keyboard-shortcut-catalogue';
import type { DocumentShortcut } from './keyboard-shortcuts';

export function shortcutLabel(shortcut: DocumentShortcut, locale: string): string {
  return shortcut.labels[locale as ShortcutLocale] ?? shortcut.labels.en;
}
