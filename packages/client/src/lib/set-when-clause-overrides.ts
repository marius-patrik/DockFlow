import { keybindingsState } from './keybindings';
import { emit } from './keybindings-emit';

export function setWhenClauseOverrides(next: Record<string, string>) {
  const signature = JSON.stringify(next);
  if (signature === JSON.stringify(keybindingsState.whenClauseOverrides)) return;
  keybindingsState.whenClauseOverrides = { ...next };
  emit();
}
