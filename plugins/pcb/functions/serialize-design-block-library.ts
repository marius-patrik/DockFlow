import type { DesignBlock } from './schematic-design-blocks';

export function serializeDesignBlockLibrary(library: DesignBlock[]): string {
  return JSON.stringify({ format: 'dockflow-design-blocks', version: 1, blocks: library }, null, 2);
}
