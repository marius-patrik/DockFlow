import {
  duplicateReferences,
  type PlacedSymbol,
  type Schematic,
  type SymbolField,
} from './schematic';
import type { SymbolProperties } from './schematic-symbols';
import {
  BUILTIN_SYMBOLS,
  type SymbolDef,
  symbolBodyStyles,
  symbolUnitCount,
} from './symbol-library';

/** Apply the properties-dialog contract with validation. */
export function applySymbolProperties(
  schematic: Schematic,
  uuid: string,
  properties: Omit<SymbolProperties, 'uuid' | 'libId' | 'unitCount' | 'bodyStyles'>,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
): { schematic: Schematic; applied: boolean; message: string } {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return { schematic, applied: false, message: 'Symbol not found.' };
  const reference = properties.reference.trim();
  if (!reference) return { schematic, applied: false, message: 'Reference must not be empty.' };
  const def =
    schematic.embeddedSymbols.find((entry) => entry.libId === placed.libId) ??
    library.find((entry) => entry.libId === placed.libId);
  const unitCount = def ? symbolUnitCount(def) : 1;
  const unit = Math.min(unitCount, Math.max(1, Math.floor(properties.unit) || 1));
  const bodyStyle =
    def && symbolBodyStyles(def).includes(properties.bodyStyle) ? properties.bodyStyle : 1;
  const fields: SymbolField[] = [];
  const seenFields = new Set<string>();
  for (const field of properties.fields) {
    const name = field.name.trim();
    if (!name || seenFields.has(name.toLowerCase())) continue;
    seenFields.add(name.toLowerCase());
    fields.push({ name, value: field.value, visible: field.visible });
  }
  const candidate: PlacedSymbol = {
    uuid: placed.uuid,
    libId: placed.libId,
    reference,
    value: properties.value,
    footprint: properties.footprint.trim(),
    x: Number.isFinite(properties.x) ? properties.x : placed.x,
    y: Number.isFinite(properties.y) ? properties.y : placed.y,
    angle: (((Math.round(properties.angle / 90) * 90) % 360) + 360) % 360,
    ...(properties.mirror ? { mirror: properties.mirror } : {}),
    ...(properties.datasheet.trim() ? { datasheet: properties.datasheet.trim() } : {}),
    ...(fields.length ? { fields } : {}),
    ...(unit > 1 ? { unit } : {}),
    ...(bodyStyle === 2 ? { bodyStyle } : {}),
    ...(properties.dnp ? { dnp: true } : {}),
    ...(properties.inBom ? {} : { inBom: false }),
    ...(properties.onBoard ? {} : { onBoard: false }),
    ...(properties.excludeFromSim ? { excludeFromSim: true } : {}),
  };
  const next: Schematic = {
    ...schematic,
    symbols: schematic.symbols.map((symbol) => (symbol.uuid === uuid ? candidate : symbol)),
  };
  if (duplicateReferences(next).includes(reference))
    return {
      schematic,
      applied: false,
      message: `Reference ${reference} is already used by another package.`,
    };
  return { schematic: next, applied: true, message: `Updated ${reference}.` };
}
