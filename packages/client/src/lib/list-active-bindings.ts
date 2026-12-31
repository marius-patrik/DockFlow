import { bindingFor } from './binding-for';
import { commandEnabled } from './keybindings-command-enabled';
import { listCommands } from './list-commands';

/** Binding strings currently bound to a handler (for iframe key forwarding). */
export function listActiveBindings(): string[] {
  const bindings = new Set<string>();
  for (const command of listCommands()) {
    if (!command.handler) continue;
    if (!commandEnabled(command)) continue;
    const binding = bindingFor(command.id);
    if (binding) bindings.add(binding);
  }
  return [...bindings];
}
