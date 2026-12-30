import type { Schematic } from '../schematic';
import { boundsOf } from './bounds-of';
import type { Bounds } from './schematic-editor-types';
import { schematicItems } from './schematic-items';

export function schematicBounds(schematic: Schematic): Bounds | null {
  const items = schematicItems(schematic);
  if (items.length === 0) return null;
  return boundsOf(
    items.flatMap((entry) => [
      [entry.bounds.minX, entry.bounds.minY] as [number, number],
      [entry.bounds.maxX, entry.bounds.maxY] as [number, number],
    ]),
  );
}
