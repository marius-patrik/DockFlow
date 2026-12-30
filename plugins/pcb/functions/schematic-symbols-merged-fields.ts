import type { PlacedSymbol } from './schematic';
import type { FieldMergeMode } from './schematic-symbols';
import type { SymbolDef } from './symbol-library';

export function mergedFields(
  placed: PlacedSymbol,
  def: SymbolDef,
  mode: FieldMergeMode,
): Pick<PlacedSymbol, 'value' | 'footprint' | 'datasheet' | 'fields'> {
  if (mode === 'reset')
    return {
      value: def.name,
      footprint: def.footprint,
      ...(def.datasheet ? { datasheet: def.datasheet } : {}),
    };
  if (mode === 'library')
    return {
      value: def.name,
      footprint: def.footprint || placed.footprint,
      ...(def.datasheet
        ? { datasheet: def.datasheet }
        : placed.datasheet
          ? { datasheet: placed.datasheet }
          : {}),
      ...(placed.fields?.length ? { fields: placed.fields } : {}),
    };
  return {
    value: placed.value,
    footprint: placed.footprint || def.footprint,
    ...(placed.datasheet
      ? { datasheet: placed.datasheet }
      : def.datasheet
        ? { datasheet: def.datasheet }
        : {}),
    ...(placed.fields?.length ? { fields: placed.fields } : {}),
  };
}
