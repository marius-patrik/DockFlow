import type { Schematic } from '../schematic';
import { boundsOf } from './bounds-of';
import { schematicItems } from './schematic-items';

export function selectionCentre(schematic: Schematic, uuids: string[]): [number, number] {
  const items = schematicItems(schematic).filter((entry) => uuids.includes(entry.uuid));
  if (items.length === 0) return [0, 0];
  const bounds = boundsOf(
    items.flatMap((entry) => [
      [entry.bounds.minX, entry.bounds.minY] as [number, number],
      [entry.bounds.maxX, entry.bounds.maxY] as [number, number],
    ]),
  );
  return [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2];
}
