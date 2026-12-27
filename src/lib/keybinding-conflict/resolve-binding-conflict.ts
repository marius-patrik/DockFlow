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
  for (const conflictId of conflictIds) {
    next[conflictId] =
      resolution === 'swap' && conflictIds.length === 1 ? previousBinding : '';
  }
  return next;
}
