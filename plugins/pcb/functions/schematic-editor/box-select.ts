import type { Schematic } from '../schematic';
import type { Bounds, SchematicItemKind } from './schematic-editor-types';
import { schematicItems } from './schematic-items';

export function boxSelect(
  schematic: Schematic,
  rect: Bounds,
  mode: 'contain' | 'intersect' = 'contain',
  filter: SchematicItemKind[] = [],
): string[] {
  const box: Bounds = {
    minX: Math.min(rect.minX, rect.maxX),
    minY: Math.min(rect.minY, rect.maxY),
    maxX: Math.max(rect.minX, rect.maxX),
    maxY: Math.max(rect.minY, rect.maxY),
  };
  return schematicItems(schematic)
    .filter((entry) => filter.length === 0 || filter.includes(entry.kind))
    .filter((entry) =>
      mode === 'contain'
        ? entry.bounds.minX >= box.minX &&
          entry.bounds.maxX <= box.maxX &&
          entry.bounds.minY >= box.minY &&
          entry.bounds.maxY <= box.maxY
        : entry.bounds.minX <= box.maxX &&
          entry.bounds.maxX >= box.minX &&
          entry.bounds.minY <= box.maxY &&
          entry.bounds.maxY >= box.minY,
    )
    .map((entry) => entry.uuid);
}
