import type { Schematic } from '../schematic';
import { selectionCentre } from './selection-centre';
import { transformSelection } from './transform-selection';

export function rotateSelection(schematic: Schematic, uuids: string[], degrees = 90): Schematic {
  const [cx, cy] = selectionCentre(schematic, uuids);
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return transformSelection(
    schematic,
    uuids,
    (x, y) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos],
    degrees,
  );
}
