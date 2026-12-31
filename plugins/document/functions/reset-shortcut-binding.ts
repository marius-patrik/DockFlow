import type { ShortcutOverrides } from './keyboard-shortcuts';

export function resetShortcutBinding(
  overrides: ShortcutOverrides,
  commandId: string,
): ShortcutOverrides {
  const next = { ...overrides };
  delete next[commandId];
  return next;
}
