import { DOCUMENT_SHORTCUTS, type ShortcutOverrides } from './keyboard-shortcuts';

export function resetAllShortcutBindings(overrides: ShortcutOverrides): ShortcutOverrides {
  const next = { ...overrides };
  for (const shortcut of DOCUMENT_SHORTCUTS) delete next[shortcut.id];
  return next;
}
