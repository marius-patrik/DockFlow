import { runCommandById as runLibCommandById } from '@dockflow/lib/keybindings';
import { commands } from './keybindings';
import { resolveCommandId } from './resolve-command-id';

/** Run a registered command by id (custom context-menu actions). */
export function runCommandById(commandId: string, argument?: string): boolean {
  const command = commands.get(resolveCommandId(commandId));
  if (command?.handler) {
    command.handler(argument?.trim() ? argument.trim() : undefined);
    return true;
  }
  // Lib-registered command (#1819).
  return runLibCommandById(commandId, argument);
}
