import { registerCommand as registerLibCommand } from '@dockflow/lib/keybindings';
import { commands, type KeyCommand } from './keybindings';
import { emit } from './keybindings-emit';

/**
 * Register in both registries while the shell migrates to
 * `@dockflow/lib/keybindings`: shell key handling reads the client
 * registry, extracted panels (keybindings editor) read the lib one.
 * One registration must be visible to both, and disposal removes both.
 */
export function registerCommand(command: KeyCommand): () => void {
  const disposeLib = registerLibCommand(command);
  const existing = commands.get(command.id);
  commands.set(command.id, command);
  // useKeyCommand re-registers on every render to keep the handler
  // closure fresh; only emit when the visible registry actually
  // changes, otherwise version subscribers re-render -> re-register ->
  // emit loops forever (Maximum update depth in BrowserPanel).
  if (
    !existing ||
    existing.label !== command.label ||
    existing.category !== command.category ||
    existing.defaultBinding !== command.defaultBinding ||
    Boolean(existing.handler) !== Boolean(command.handler)
  ) {
    emit();
  }
  return () => {
    disposeLib();
    if (commands.get(command.id) === command) {
      commands.delete(command.id);
      emit();
    }
  };
}
