import { registerCommandAlias as registerLibCommandAlias } from '@dockflow/lib/keybindings';
import { aliases, type CommandAlias } from './keybindings';
import { emit } from './keybindings-emit';

export function registerCommandAlias(alias: CommandAlias): () => void {
  const disposeLib = registerLibCommandAlias(alias);
  const existing = aliases.get(alias.id);
  aliases.set(alias.id, alias);
  if (
    !existing ||
    existing.label !== alias.label ||
    existing.category !== alias.category ||
    existing.targetId !== alias.targetId ||
    existing.defaultBinding !== alias.defaultBinding
  ) {
    emit();
  }
  return () => {
    disposeLib();
    if (aliases.get(alias.id) === alias) {
      aliases.delete(alias.id);
      emit();
    }
  };
}
