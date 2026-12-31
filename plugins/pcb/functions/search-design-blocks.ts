import type { DesignBlock } from './schematic-design-blocks';
import { fold } from './schematic-design-blocks-fold';

export function searchDesignBlocks(library: DesignBlock[], query: string): DesignBlock[] {
  const needle = fold(query.trim());
  if (!needle) return library;
  return library.filter((entry) =>
    fold(
      `${entry.name} ${entry.description} ${entry.symbols.map((s) => s.reference).join(' ')}`,
    ).includes(needle),
  );
}
