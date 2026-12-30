import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import { effectiveBinding } from './effective-binding';
import {
  CONTEXT_SHARED_BINDINGS,
  DOCUMENT_SHORTCUTS,
  type ShortcutBindingConflict,
  type ShortcutOverrides,
} from './keyboard-shortcuts';

/** Bindings claimed by more than one catalogue command. */
export function findShortcutConflicts(
  overrides: ShortcutOverrides,
  shell: ShellKind = detectShellKind(),
): ShortcutBindingConflict[] {
  const byBinding = new Map<string, string[]>();
  for (const shortcut of DOCUMENT_SHORTCUTS) {
    const binding = effectiveBinding(shortcut, overrides, shell);
    if (!binding) continue;
    byBinding.set(binding, [...(byBinding.get(binding) ?? []), shortcut.id]);
  }
  return [...byBinding.entries()]
    .filter(([binding, ids]) => ids.length > 1 && !CONTEXT_SHARED_BINDINGS.has(binding))
    .map(([binding, commandIds]) => ({ binding, commandIds }));
}
