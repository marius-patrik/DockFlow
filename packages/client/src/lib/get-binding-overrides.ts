import { keybindingsState } from './keybindings';

export function getBindingOverrides(): Record<string, string> {
  return keybindingsState.overrides;
}
