import { keybindingsState } from './keybindings';
import { emit } from './keybindings-emit';

export function setBindingOverrides(next: Record<string, string>) {
  const signature = JSON.stringify(next);
  if (signature === JSON.stringify(keybindingsState.overrides)) return;
  keybindingsState.overrides = { ...next };
  emit();
}
