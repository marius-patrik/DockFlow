import type { DesignBlock } from './schematic-design-blocks';
import { fold } from './schematic-design-blocks-fold';

export function upsertDesignBlock(library: DesignBlock[], block: DesignBlock): DesignBlock[] {
  const rest = library.filter(
    (entry) => !(entry.scope === block.scope && fold(entry.name) === fold(block.name)),
  );
  return [...rest, block].sort((a, b) => a.name.localeCompare(b.name));
}
