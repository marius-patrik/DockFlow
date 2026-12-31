import {
  getBindingOverrides as getLibBindingOverrides,
  bindingFor as libBindingFor,
} from '@dockflow/lib/keybindings';
import { aliases, commands, keybindingsState } from './keybindings';

export function bindingFor(commandId: string): string {
  return (
    keybindingsState.overrides[commandId] ??
    // Override written through the lib settings copy (#1819).
    getLibBindingOverrides()[commandId] ??
    commands.get(commandId)?.defaultBinding ??
    aliases.get(commandId)?.defaultBinding ??
    // Lib-registered command (omnibar mod+l) default.
    libBindingFor(commandId)
  );
}
