import { type PlacedSymbol, type Schematic, symbolDefFor } from './schematic';
import type { PinSwapResult } from './schematic-directives';
import { symbolPinsFor } from './symbol-library';
import { unitSuffix } from './unit-suffix';

/**
 * Swap two physical pins of a placed unit. The remap composes with any
 * existing swaps; swapping the same pair again restores identity.
 */
export function swapPins(
  schematic: Schematic,
  uuid: string,
  pinA: string,
  pinB: string,
): PinSwapResult {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  const fail = (message: string): PinSwapResult => ({
    schematic,
    swapped: false,
    message,
    pinSwaps: placed?.pinSwaps ?? {},
  });
  if (!placed) return fail('Symbol not found.');
  if (pinA === pinB) return fail('Choose two different pins to swap.');
  const def = symbolDefFor(schematic, placed.libId);
  if (!def) return fail(`No definition for ${placed.libId}.`);
  const pins = symbolPinsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1);
  const a = pins.find((pin) => pin.number === pinA);
  const b = pins.find((pin) => pin.number === pinB);
  if (!a || !b)
    return fail(
      `Pins ${pinA} and ${pinB} must both belong to ${placed.reference}${unitSuffix(placed.unit ?? 1)}.`,
    );
  if (a.hidden || b.hidden) return fail('Hidden pins cannot be swapped.');
  if (a.electricalType !== b.electricalType)
    return fail(
      `Pin ${pinA} (${a.electricalType}) and pin ${pinB} (${b.electricalType}) have different electrical types.`,
    );
  const current = { ...(placed.pinSwaps ?? {}) };
  const effectiveA = current[pinA] ?? pinA;
  const effectiveB = current[pinB] ?? pinB;
  const setSwap = (physical: string, effective: string) => {
    if (physical === effective) delete current[physical];
    else current[physical] = effective;
  };
  setSwap(pinA, effectiveB);
  setSwap(pinB, effectiveA);
  const nextPlaced: PlacedSymbol = { ...placed };
  if (Object.keys(current).length) nextPlaced.pinSwaps = current;
  else delete nextPlaced.pinSwaps;
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) => (symbol.uuid === uuid ? nextPlaced : symbol)),
    },
    swapped: true,
    message:
      Object.keys(current).length === 0
        ? `Pins ${pinA} and ${pinB} of ${placed.reference} restored to their original numbers.`
        : `Swapped pins ${pinA} and ${pinB} of ${placed.reference} (now ${effectiveB} and ${effectiveA}).`,
    pinSwaps: current,
  };
}
