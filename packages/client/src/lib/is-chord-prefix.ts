import { bindingFor } from './binding-for';
import { commandEnabled } from './keybindings-command-enabled';
import { listCommands } from './list-commands';

/** True when some command's binding starts with `stroke` as chord prefix. */
export function isChordPrefix(stroke: string): boolean {
  for (const command of listCommands()) {
    if (!command.handler) continue;
    if (!commandEnabled(command)) continue;
    const binding = bindingFor(command.id);
    if (binding.startsWith(`${stroke} `)) return true;
  }
  return false;
}
