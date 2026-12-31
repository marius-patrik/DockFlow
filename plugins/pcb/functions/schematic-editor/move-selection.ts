import type { Schematic } from '../schematic';
import { transformSelection } from './transform-selection';

export function moveSelection(
  schematic: Schematic,
  uuids: string[],
  dx: number,
  dy: number,
): Schematic {
  return transformSelection(schematic, uuids, (x, y) => [x + dx, y + dy]);
}
