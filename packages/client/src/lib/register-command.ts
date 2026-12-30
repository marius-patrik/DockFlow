import { commands, type KeyCommand } from './keybindings';
import { emit } from './keybindings-emit';

export function registerCommand(command: KeyCommand): () => void {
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
    if (commands.get(command.id) === command) {
      commands.delete(command.id);
      emit();
    }
  };
}
