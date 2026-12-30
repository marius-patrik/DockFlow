import { symbolPinsFor } from '../symbol-library';
import type { PlacedSymbol, Schematic } from './schematic-types';
import { symbolDefFor } from './symbol-def-for';

/** Pin connection points of a placed symbol in sheet coordinates. */
export function placedPins(
  schematic: Schematic,
  placed: PlacedSymbol,
): Array<{ number: string; name: string; x: number; y: number; electricalType: string }> {
  const def = symbolDefFor(schematic, placed.libId);
  if (!def) return [];
  const radians = (placed.angle * Math.PI) / 180;
  return symbolPinsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1).map((pin) => {
    // Symbol space is Y-up; sheet space is Y-down.
    let x = pin.x;
    let y = -pin.y;
    if (placed.mirror === 'x') y = -y;
    if (placed.mirror === 'y') x = -x;
    const rotatedX = x * Math.cos(radians) - y * Math.sin(radians);
    const rotatedY = x * Math.sin(radians) + y * Math.cos(radians);
    return {
      number: placed.pinSwaps?.[pin.number] ?? pin.number,
      name: pin.name,
      x: placed.x + rotatedX,
      y: placed.y + rotatedY,
      electricalType: pin.electricalType,
    };
  });
}
