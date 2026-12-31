import { listCommands as listLibCommands } from '@dockflow/lib/keybindings';
import { aliases, type CommandAlias, commands, type KeyCommand } from './keybindings';
import { runCommandById } from './run-command-by-id';

function aliasAsCommand(alias: CommandAlias): KeyCommand {
  return {
    id: alias.id,
    label: alias.label,
    category: alias.category,
    defaultBinding: alias.defaultBinding ?? '',
    allowInInput: alias.allowInInput,
    whenClause: alias.whenClause,
    aliasOf: alias.targetId,
    handler: () => runCommandById(alias.targetId),
  };
}

/**
 * One visible registry (#1819): commands registered through
 * @dockflow/lib (omnibar mod+l, plugin panels) dispatch in the shell
 * alongside client-registered ones. Client entries win on id
 * collision (registerCommand dual-registers, so lib holds a copy).
 */
export function listCommands(): KeyCommand[] {
  const byId = new Map<string, KeyCommand>();
  for (const command of listLibCommands()) byId.set(command.id, command as KeyCommand);
  for (const command of commands.values()) byId.set(command.id, command);
  for (const alias of aliases.values()) byId.set(alias.id, aliasAsCommand(alias));
  return [...byId.values()].sort(
    (a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label),
  );
}
