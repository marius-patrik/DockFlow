import type { Schematic } from './schematic';
import { swapUnits } from './swap-units';
import { unitSuffix } from './unit-suffix';

/** Gate swap by package reference + unit numbers. */
export function swapGates(
  schematic: Schematic,
  reference: string,
  unitA: number,
  unitB: number,
): { schematic: Schematic; swapped: boolean; message: string } {
  const a = schematic.symbols.find(
    (symbol) => symbol.reference === reference && (symbol.unit ?? 1) === unitA,
  );
  const b = schematic.symbols.find(
    (symbol) => symbol.reference === reference && (symbol.unit ?? 1) === unitB,
  );
  if (!a || !b)
    return {
      schematic,
      swapped: false,
      message: `Units ${unitSuffix(unitA)} and ${unitSuffix(unitB)} of ${reference} must both be placed.`,
    };
  return swapUnits(schematic, a.uuid, b.uuid);
}
