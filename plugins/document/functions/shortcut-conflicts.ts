import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import type { ShortcutAssignments, ShortcutConflict } from './keyboard-shortcuts';
import { resolveAssignments } from './resolve-assignments';

/** Bindings claimed by more than one command in a template. */
export function shortcutConflicts(
  assignments: ShortcutAssignments,
  template: string,
  shell: ShellKind = detectShellKind(),
): ShortcutConflict[] {
  const byBinding = new Map<string, string[]>();
  for (const entry of resolveAssignments(assignments, template, shell)) {
    if (!entry.effectiveBinding) continue;
    const scope = `${entry.context ?? 'global'}:${entry.effectiveBinding}`;
    const ids = byBinding.get(scope) ?? [];
    ids.push(entry.id);
    byBinding.set(scope, ids);
  }
  return [...byBinding.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([scope, shortcutIds]) => ({ binding: scope.split(':').slice(1).join(':'), shortcutIds }))
    .sort((a, b) => a.binding.localeCompare(b.binding));
}
