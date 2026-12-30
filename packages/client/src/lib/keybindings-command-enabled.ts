import { whenClauseMatches } from './keybinding-when/evaluate-when-clause';
import { getContextKeys } from './keybinding-when/get-context-keys';
import type { KeyCommand } from './keybindings';
import { whenClauseFor } from './when-clause-for';

/** Function gate + when-clause both pass for this command right now. */
export function commandEnabled(command: KeyCommand): boolean {
  if (command.when && !command.when()) return false;
  return whenClauseMatches(whenClauseFor(command.id), getContextKeys());
}
