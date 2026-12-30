import type { DesignBlock } from './schematic-design-blocks';

export function removeDesignBlock(library: DesignBlock[], id: string): DesignBlock[] {
  return library.filter((entry) => entry.id !== id);
}
