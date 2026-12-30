import type { Schematic } from '../schematic';
import { moveSelection } from './move-selection';
import type { SchematicItem } from './schematic-editor-types';
import { schematicItems } from './schematic-items';

export function distributeSelection(
  schematic: Schematic,
  uuids: string[],
  axis: 'horizontal' | 'vertical',
): Schematic {
  const items = schematicItems(schematic)
    .filter((entry) => uuids.includes(entry.uuid))
    .sort((a, b) =>
      axis === 'horizontal' ? a.centre[0] - b.centre[0] : a.centre[1] - b.centre[1],
    );
  if (items.length < 3) return schematic;
  const index = axis === 'horizontal' ? 0 : 1;
  const first = (items[0] as SchematicItem).centre[index];
  const last = (items[items.length - 1] as SchematicItem).centre[index];
  const step = (last - first) / (items.length - 1);
  let result = schematic;
  items.forEach((entry, position) => {
    const delta = first + step * position - entry.centre[index];
    if (delta !== 0)
      result = moveSelection(
        result,
        [entry.uuid],
        axis === 'horizontal' ? delta : 0,
        axis === 'vertical' ? delta : 0,
      );
  });
  return result;
}
