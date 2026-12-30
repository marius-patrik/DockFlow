import { remainingUnits } from './remaining-units';
import { newUuid, nextReference, type PlacedSymbol, type Schematic } from './schematic';
import type { PlaceSymbolOptions } from './schematic-symbols';
import { type SymbolDef, symbolBodyStyles, symbolUnitCount } from './symbol-library';

export function placeSymbolUnit(
  schematic: Schematic,
  def: SymbolDef,
  options: PlaceSymbolOptions,
): { schematic: Schematic; placed: PlacedSymbol; nextUnit: number | null } {
  const unitCount = symbolUnitCount(def);
  const unit = Math.min(unitCount, Math.max(1, Math.floor(options.unit ?? 1)));
  const bodyStyle = symbolBodyStyles(def).includes(options.bodyStyle ?? 1)
    ? (options.bodyStyle ?? 1)
    : 1;
  const reference =
    options.reference ??
    (def.referencePrefix.startsWith('#')
      ? `${def.referencePrefix}${schematic.symbols.filter((s) => s.libId === def.libId).length + 1}`
      : nextReference(schematic, def.referencePrefix));
  const placed: PlacedSymbol = {
    uuid: newUuid(),
    libId: def.libId,
    reference,
    value: options.value ?? def.name,
    footprint: def.footprint,
    x: options.x,
    y: options.y,
    angle: options.angle ?? 0,
    ...(def.datasheet ? { datasheet: def.datasheet } : {}),
    ...(unit > 1 ? { unit } : {}),
    ...(bodyStyle === 2 ? { bodyStyle } : {}),
  };
  const next = {
    ...schematic,
    symbols: [...schematic.symbols, placed],
    embeddedSymbols: schematic.embeddedSymbols.some((entry) => entry.libId === def.libId)
      ? schematic.embeddedSymbols
      : [...schematic.embeddedSymbols, def],
  };
  const remaining = remainingUnits(next, def, reference);
  return { schematic: next, placed, nextUnit: remaining[0] ?? null };
}
