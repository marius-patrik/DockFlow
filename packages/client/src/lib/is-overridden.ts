import { keybindingsState } from './keybindings';

export function isOverridden(commandId: string): boolean {
  return commandId in keybindingsState.overrides;
}
