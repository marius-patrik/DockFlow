import type { Schematic } from '../schematic';
import { selectionCentre } from './selection-centre';
import { transformSelection } from './transform-selection';

export function mirrorSelection(schematic: Schematic, uuids: string[], axis: 'x' | 'y'): Schematic {
  const [cx, cy] = selectionCentre(schematic, uuids);
  return transformSelection(
    schematic,
    uuids,
    axis === 'x' ? (x, y) => [x, 2 * cy - y] : (x, y) => [2 * cx - x, y],
    0,
    axis,
  );
}
