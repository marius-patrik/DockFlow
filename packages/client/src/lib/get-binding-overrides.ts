import { getBindingOverrides as getLibBindingOverrides } from '@dockflow/lib/keybindings';
import { keybindingsState } from './keybindings';

export function getBindingOverrides(): Record<string, string> {
  // Overrides may be written through either settings copy; readers
  // (keybindings editor rebind spread) must see all of them or a
  // rebind wipes prior overrides (#1819).
  return { ...getLibBindingOverrides(), ...keybindingsState.overrides };
}
