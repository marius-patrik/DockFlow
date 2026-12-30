import type { Schematic } from '../schematic';
import { moveSelection } from './move-selection';
import type { AlignMode } from './schematic-editor-types';
import { schematicItems } from './schematic-items';

export function alignSelection(schematic: Schematic, uuids: string[], mode: AlignMode): Schematic {
  const items = schematicItems(schematic).filter((entry) => uuids.includes(entry.uuid));
  if (items.length < 2) return schematic;
  const target =
    mode === 'left'
      ? Math.min(...items.map((entry) => entry.bounds.minX))
      : mode === 'right'
        ? Math.max(...items.map((entry) => entry.bounds.maxX))
        : mode === 'centreX'
          ? items.reduce((sum, entry) => sum + entry.centre[0], 0) / items.length
          : mode === 'top'
            ? Math.min(...items.map((entry) => entry.bounds.minY))
            : mode === 'bottom'
              ? Math.max(...items.map((entry) => entry.bounds.maxY))
              : items.reduce((sum, entry) => sum + entry.centre[1], 0) / items.length;
  let result = schematic;
  for (const entry of items) {
    const dx =
      mode === 'left'
        ? target - entry.bounds.minX
        : mode === 'right'
          ? target - entry.bounds.maxX
          : mode === 'centreX'
            ? target - entry.centre[0]
            : 0;
    const dy =
      mode === 'top'
        ? target - entry.bounds.minY
        : mode === 'bottom'
          ? target - entry.bounds.maxY
          : mode === 'centreY'
            ? target - entry.centre[1]
            : 0;
    if (dx !== 0 || dy !== 0) result = moveSelection(result, [entry.uuid], dx, dy);
  }
  return result;
}
