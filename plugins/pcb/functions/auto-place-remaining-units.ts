import { remainingUnits } from './remaining-units';
import { newUuid, type PlacedSymbol, type Schematic, symbolDefFor } from './schematic';
import type { AutoPlaceResult } from './schematic-directives';
import { symbolPinsFor, symbolUnitCount } from './symbol-library';
import { unitSuffix } from './unit-suffix';

const snap127 = (value: number) => Math.round(value / 1.27) * 1.27;

/**
 * Place every unplaced unit of a package in a row/column grid anchored
 * at its first placed unit, skipping cells occupied by other symbols.
 */
export function autoPlaceRemainingUnits(
  schematic: Schematic,
  reference: string,
  options: { direction?: 'row' | 'column' | undefined; columns?: number | undefined } = {},
): AutoPlaceResult {
  const units = schematic.symbols.filter((symbol) => symbol.reference === reference);
  const anchor = units[0];
  if (!anchor)
    return { schematic, placed: [], message: `No placed unit of ${reference} to anchor to.` };
  const def = symbolDefFor(schematic, anchor.libId);
  if (!def) return { schematic, placed: [], message: `No definition for ${anchor.libId}.` };
  if (symbolUnitCount(def) <= 1)
    return { schematic, placed: [], message: `${reference} is a single-unit package.` };
  const remaining = remainingUnits(schematic, def, reference);
  if (!remaining.length)
    return { schematic, placed: [], message: `All units of ${reference} are already placed.` };
  const pins = symbolPinsFor(def, anchor.unit ?? 1, anchor.bodyStyle ?? 1);
  const extentX = Math.max(12.7, ...pins.map((pin) => Math.abs(pin.x) * 2));
  const extentY = Math.max(12.7, ...pins.map((pin) => Math.abs(pin.y) * 2));
  const pitchX = snap127(extentX + 5.08);
  const pitchY = snap127(extentY + 5.08);
  const columns = Math.max(
    1,
    Math.floor(options.columns ?? (options.direction === 'column' ? 1 : remaining.length)),
  );
  const occupied = schematic.symbols.map((symbol) => ({ x: symbol.x, y: symbol.y }));
  const isFree = (x: number, y: number) =>
    occupied.every(
      (cell) => Math.abs(cell.x - x) > pitchX / 2 || Math.abs(cell.y - y) > pitchY / 2,
    );
  const placed: AutoPlaceResult['placed'] = [];
  const symbols = [...schematic.symbols];
  let cell = 1;
  for (const unit of remaining) {
    let x = anchor.x;
    let y = anchor.y;
    for (;;) {
      const col = cell % columns;
      const row = Math.floor(cell / columns);
      x = snap127(anchor.x + col * pitchX);
      y = snap127(anchor.y + row * pitchY);
      cell++;
      if (isFree(x, y)) break;
    }
    const symbol: PlacedSymbol = {
      ...anchor,
      uuid: newUuid(),
      x,
      y,
      ...(unit > 1 ? { unit } : {}),
    };
    if (unit === 1) delete symbol.unit;
    delete symbol.pinSwaps;
    symbols.push(symbol);
    occupied.push({ x, y });
    placed.push({ uuid: symbol.uuid, unit, x, y });
  }
  return {
    schematic: { ...schematic, symbols },
    placed,
    message: `Placed ${placed.map((entry) => `${reference}${unitSuffix(entry.unit)}`).join(', ')}.`,
  };
}
