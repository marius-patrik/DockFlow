import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import { defaultBinding } from './default-binding';
import type { DocumentShortcut, ShortcutOverrides } from './keyboard-shortcuts';
import { normalizeShortcutBinding } from './normalize-shortcut-binding';

/** Effective binding: override wins, empty string = removed. */
export function effectiveBinding(
  shortcut: DocumentShortcut,
  overrides: ShortcutOverrides,
  shell: ShellKind = detectShellKind(),
): string {
  const override = overrides[shortcut.id];
  if (override === undefined) return defaultBinding(shortcut, shell);
  return normalizeShortcutBinding(override) ?? '';
}
