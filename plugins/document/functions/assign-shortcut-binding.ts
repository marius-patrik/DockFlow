import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import { effectiveBinding } from './effective-binding';
import { BY_ID, DOCUMENT_SHORTCUTS, type ShortcutOverrides } from './keyboard-shortcuts';
import { normalizeShortcutBinding } from './normalize-shortcut-binding';

/**
 * Assign `binding` to a command. With `steal`, every other command
 * holding the binding is unassigned (empty override); without it the
 * conflict is left in place for the caller to surface.
 */
export function assignShortcutBinding(
  overrides: ShortcutOverrides,
  commandId: string,
  binding: string,
  steal = false,
  shell: ShellKind = detectShellKind(),
): ShortcutOverrides {
  const normalized = normalizeShortcutBinding(binding);
  if (!BY_ID.has(commandId) || !normalized) return overrides;
  const next = { ...overrides, [commandId]: normalized };
  if (steal) {
    for (const shortcut of DOCUMENT_SHORTCUTS) {
      if (shortcut.id !== commandId && effectiveBinding(shortcut, next, shell) === normalized) {
        next[shortcut.id] = '';
      }
    }
  }
  return next;
}
