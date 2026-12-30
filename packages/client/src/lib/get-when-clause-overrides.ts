import { keybindingsState } from './keybindings';

export function getWhenClauseOverrides(): Record<string, string> {
  return keybindingsState.whenClauseOverrides;
}
