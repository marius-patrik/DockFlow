import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import { effectiveBinding } from './effective-binding';
import {
  DOCUMENT_SHORTCUTS,
  type DocumentShortcut,
  type ShortcutOverrides,
} from './keyboard-shortcuts';
import { normalizeShortcutBinding } from './normalize-shortcut-binding';

/** Command a pressed binding runs under these overrides, if any. */
export function matchShortcut(
  binding: string,
  overrides: ShortcutOverrides,
  context: 'tables' | 'outline' | 'document' = 'document',
  shell: ShellKind = detectShellKind(),
): DocumentShortcut | null {
  const normalized = normalizeShortcutBinding(binding);
  const matches = DOCUMENT_SHORTCUTS.filter(
    (shortcut) => effectiveBinding(shortcut, overrides, shell) === normalized,
  );
  if (matches.length <= 1) return matches[0] ?? null;
  return (
    matches.find((shortcut) => shortcut.category === context) ??
    matches.find((shortcut) => shortcut.category !== 'tables') ??
    matches[0] ??
    null
  );
}
