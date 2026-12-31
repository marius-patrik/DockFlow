import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import { defaultBinding } from './default-binding';
import { effectiveBinding } from './effective-binding';
import type { DocumentShortcut, ShortcutOverrides } from './keyboard-shortcuts';

export function isShortcutOverridden(
  shortcut: DocumentShortcut,
  overrides: ShortcutOverrides,
  shell: ShellKind = detectShellKind(),
): boolean {
  return (
    shortcut.id in overrides &&
    effectiveBinding(shortcut, overrides, shell) !== defaultBinding(shortcut, shell)
  );
}
