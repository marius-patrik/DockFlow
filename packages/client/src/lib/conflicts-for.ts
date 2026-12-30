import { bindingFor } from './binding-for';
import { whenClausesAreDisjoint } from './keybinding-when/when-clauses-are-disjoint';
import type { KeyCommand } from './keybindings';
import { listCommands } from './list-commands';
import { resolveCommandId } from './resolve-command-id';
import { whenClauseFor } from './when-clause-for';

/** Commands (other than `exceptId`) currently bound to `binding`. */
export function conflictsFor(binding: string, exceptId?: string): KeyCommand[] {
  if (!binding) return [];
  const exceptCanonical = exceptId ? resolveCommandId(exceptId) : null;
  return listCommands().filter(
    (command) =>
      command.id !== exceptId &&
      // An alias and its target sharing a binding is one command, not a conflict.
      resolveCommandId(command.id) !== exceptCanonical &&
      bindingFor(command.id) === binding &&
      // Same key under provably disjoint when-clauses is not a conflict.
      !(exceptId && whenClausesAreDisjoint(whenClauseFor(command.id), whenClauseFor(exceptId))),
  );
}
