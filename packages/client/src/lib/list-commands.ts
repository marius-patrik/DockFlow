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

export function listCommands(): KeyCommand[] {
  return [...commands.values(), ...[...aliases.values()].map(aliasAsCommand)].sort(
    (a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label),
  );
}
