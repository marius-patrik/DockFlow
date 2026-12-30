import { keybindingsState, listeners } from './keybindings';

export function emit() {
  keybindingsState.version += 1;
  for (const listener of listeners) listener();
}
