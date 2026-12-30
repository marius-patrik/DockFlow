import { aliases, commands, keybindingsState } from './keybindings';

export function bindingFor(commandId: string): string {
  return (
    keybindingsState.overrides[commandId] ??
    commands.get(commandId)?.defaultBinding ??
    aliases.get(commandId)?.defaultBinding ??
    ''
  );
}
