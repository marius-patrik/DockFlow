export type BindingConflictResolution = 'replace' | 'swap';

/**
 * Compute the new `keybindings.overrides` record for resolving a
 * rebind conflict. `replace` assigns `binding` to `commandId` and
 * unbinds every conflicting command (explicit empty override, so a
 * default or profile layer cannot resurrect the conflict). `swap`
 * exchanges bindings with the single conflicting command, which
 * receives `previousBinding` (the binding `commandId` held before).
 * Inputs are not mutated.
 */
export function resolveBindingConflict(
  overrides: Record<string, string>,
  commandId: string,
  binding: string,
  conflictIds: string[],
  resolution: BindingConflictResolution,
  previousBinding: string,
): Record<string, string> {
  const next = { ...overrides, [commandId]: binding };
  // The command itself is never its own conflict (a stale caller list
  // must not unbind the binding just assigned); duplicates collapse
  // so a repeated id still counts as the single swap partner.
  const conflicts = [...new Set(conflictIds)].filter((conflictId) => conflictId !== commandId);
  for (const conflictId of conflicts) {
    next[conflictId] = resolution === 'swap' && conflicts.length === 1 ? previousBinding : '';
  }
  return next;
}
