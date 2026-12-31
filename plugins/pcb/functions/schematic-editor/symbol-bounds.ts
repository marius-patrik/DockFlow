import { type PlacedSymbol, placedPins, type Schematic } from '../schematic';
import { boundsOf } from './bounds-of';
import type { Bounds } from './schematic-editor-types';

export function symbolBounds(schematic: Schematic, placed: PlacedSymbol): Bounds {
  const pins = placedPins(schematic, placed).map((pin) => [pin.x, pin.y] as [number, number]);
  return boundsOf([[placed.x, placed.y], ...pins], 2.54);
}
