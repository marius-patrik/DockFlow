import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import type { ShortcutAssignments } from './keyboard-shortcuts';
import { resolveAssignments } from './resolve-assignments';

/** Sorted listing for §18 print-what key assignments. */
export function printKeyAssignments(
  assignments: ShortcutAssignments = {},
  template = 'Normal',
  shell: ShellKind = detectShellKind(),
): Array<{ keys: string; command: string }> {
  return resolveAssignments(assignments, template, shell)
    .filter((entry) => entry.effectiveBinding)
    .map((entry) => ({
      keys: entry.effectiveBinding as string,
      command: `${entry.category.charAt(0).toUpperCase()}${entry.category.slice(1)}: ${entry.label}`,
    }))
    .sort((a, b) => a.keys.localeCompare(b.keys) || a.command.localeCompare(b.command));
}
