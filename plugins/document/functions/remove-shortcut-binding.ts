import { BY_ID, type ShortcutOverrides } from './keyboard-shortcuts';

export function removeShortcutBinding(
  overrides: ShortcutOverrides,
  commandId: string,
): ShortcutOverrides {
  if (!BY_ID.has(commandId)) return overrides;
  return { ...overrides, [commandId]: '' };
}
