import { type Schematic, symbolDefFor } from './schematic';
import type { SwappablePinGroup } from './schematic-directives';
import { symbolPinsFor } from './symbol-library';

/** Pins of the placed unit that may swap: same electrical type, visible. */
export function swappablePinGroups(schematic: Schematic, uuid: string): SwappablePinGroup[] {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return [];
  const def = symbolDefFor(schematic, placed.libId);
  if (!def) return [];
  const groups = new Map<string, SwappablePinGroup['pins']>();
  for (const pin of symbolPinsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1)) {
    if (pin.hidden) continue;
    const pins = groups.get(pin.electricalType) ?? [];
    pins.push({
      number: pin.number,
      effectiveNumber: placed.pinSwaps?.[pin.number] ?? pin.number,
      name: pin.name,
    });
    groups.set(pin.electricalType, pins);
  }
  return [...groups.entries()]
    .filter(([, pins]) => pins.length >= 2)
    .map(([electricalType, pins]) => ({ electricalType, pins }))
    .sort((a, b) => a.electricalType.localeCompare(b.electricalType));
}
