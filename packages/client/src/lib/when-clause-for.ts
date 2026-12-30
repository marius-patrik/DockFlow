import { aliases, commands, keybindingsState } from './keybindings';
import { resolveCommandId } from './resolve-command-id';

/**
 * Effective when-clause for a command/alias id: the settings record
 * wins (empty string clears), then the alias's own default, then the
 * canonical command's registered default.
 */
export function whenClauseFor(commandId: string): string {
  if (commandId in keybindingsState.whenClauseOverrides)
    return keybindingsState.whenClauseOverrides[commandId] ?? '';
  const alias = aliases.get(commandId);
  if (alias?.whenClause) return alias.whenClause;
  const canonical = resolveCommandId(commandId);
  if (canonical !== commandId && canonical in keybindingsState.whenClauseOverrides) {
    return keybindingsState.whenClauseOverrides[canonical] ?? '';
  }
  return commands.get(canonical)?.whenClause ?? '';
}
