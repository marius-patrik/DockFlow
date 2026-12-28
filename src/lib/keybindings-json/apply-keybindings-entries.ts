import type { KeybindingJsonEntry, KeybindingsLayer } from './keybindings-json-types';

/**
 * Fold validated entries, in order, into a fresh user layer over the
 * profile-stack base. The document replaces the user layer (VS Code
 * semantics); stack bindings it does not mention stay effective.
 * A removal entry unbinds only when its key matches the binding that
 * would otherwise be effective (stack, else registered default);
 * otherwise it is a no-op reported in `notes`. A bind entry without
 * `when` is unconditional (VS Code semantics): the explicit empty
 * clause is recorded so a stack/default clause does not resurrect,
 * which is also what makes a cleared clause round-trip on export.
 */
export function applyKeybindingsEntries(
  entries: KeybindingJsonEntry[],
  base: { stack: Record<string, string>; defaults: Record<string, string> },
): KeybindingsLayer & { notes: string[] } {
  const overrides: Record<string, string> = {};
  const whenClauses: Record<string, string> = {};
  const notes: string[] = [];
  for (const entry of entries) {
    if (entry.remove) {
      const effective =
        overrides[entry.commandId] ??
        base.stack[entry.commandId] ??
        base.defaults[entry.commandId] ??
        '';
      if (effective === entry.binding) {
        overrides[entry.commandId] = '';
        // A removal carrying `when` retains that clause while unbound
        // (export writes it for an unbound command with a clause
        // override); without one, any earlier clause is dropped.
        if (entry.hasWhenClause) whenClauses[entry.commandId] = entry.whenClause;
        else delete whenClauses[entry.commandId];
      } else {
        notes.push(
          `Removal of "${entry.commandId}" skipped: ${entry.binding} is not its current binding`,
        );
      }
      continue;
    }
    overrides[entry.commandId] = entry.binding;
    whenClauses[entry.commandId] = entry.whenClause;
  }
  return { overrides, whenClauses, notes };
}
