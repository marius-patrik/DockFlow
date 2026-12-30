import type { PlacedSymbol, Schematic } from './schematic';
import type { FieldMergeMode } from './schematic-symbols';
import { mergedFields } from './schematic-symbols-merged-fields';
import { type SymbolDef, symbolBodyStyles, symbolUnitCount } from './symbol-library';

/**
 * Change the library symbol of a placement, keeping reference,
 * position, orientation, unit (clamped), body style (clamped) and
 * flags; fields merge per mode.
 */
export function changeSymbol(
  schematic: Schematic,
  uuid: string,
  def: SymbolDef,
  mode: FieldMergeMode = 'keep',
): { schematic: Schematic; changed: boolean; message: string } {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return { schematic, changed: false, message: 'Symbol not found.' };
  const unit = Math.min(placed.unit ?? 1, symbolUnitCount(def));
  const bodyStyle = symbolBodyStyles(def).includes(placed.bodyStyle ?? 1)
    ? (placed.bodyStyle ?? 1)
    : 1;
  const { unit: _unit, bodyStyle: _body, datasheet: _ds, fields: _fields, ...rest } = placed;
  const next: PlacedSymbol = {
    ...rest,
    libId: def.libId,
    ...mergedFields(placed, def, mode),
    ...(unit > 1 ? { unit } : {}),
    ...(bodyStyle === 2 ? { bodyStyle } : {}),
  };
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) => (symbol.uuid === uuid ? next : symbol)),
      embeddedSymbols: [
        ...schematic.embeddedSymbols.filter((entry) => entry.libId !== def.libId),
        def,
      ],
    },
    changed: true,
    message: `Changed ${placed.reference} to ${def.libId}.`,
  };
}
