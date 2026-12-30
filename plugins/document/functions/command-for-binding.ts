import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import type { ShortcutAssignments } from './keyboard-shortcuts';
import { normalizeBinding } from './normalize-binding';
import { resolveAssignments } from './resolve-assignments';

/** Command id for a canonical binding under a template, if any. */
export function commandForBinding(
  assignments: ShortcutAssignments,
  template: string,
  binding: string,
  shell: ShellKind = detectShellKind(),
): string | null {
  const normalized = normalizeBinding(binding);
  if (!normalized) return null;
  const hit = resolveAssignments(assignments, template, shell).find(
    (entry) => entry.effectiveBinding === normalized,
  );
  return hit?.command ?? null;
}
