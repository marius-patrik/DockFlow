import type { Schematic } from './schematic';
import type { SymbolProperties } from './schematic-symbols';
import {
  BUILTIN_SYMBOLS,
  type SymbolDef,
  symbolBodyStyles,
  symbolUnitCount,
} from './symbol-library';

export function symbolProperties(
  schematic: Schematic,
  uuid: string,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
): SymbolProperties | null {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return null;
  const def =
    schematic.embeddedSymbols.find((entry) => entry.libId === placed.libId) ??
    library.find((entry) => entry.libId === placed.libId);
  return {
    uuid: placed.uuid,
    libId: placed.libId,
    reference: placed.reference,
    value: placed.value,
    footprint: placed.footprint,
    datasheet: placed.datasheet ?? '',
    x: placed.x,
    y: placed.y,
    angle: placed.angle,
    mirror: placed.mirror ?? null,
    unit: placed.unit ?? 1,
    unitCount: def ? symbolUnitCount(def) : 1,
    bodyStyle: placed.bodyStyle ?? 1,
    bodyStyles: def ? symbolBodyStyles(def) : [1],
    dnp: placed.dnp ?? false,
    inBom: placed.inBom ?? true,
    onBoard: placed.onBoard ?? true,
    excludeFromSim: placed.excludeFromSim ?? false,
    fields: placed.fields ?? [],
  };
}
