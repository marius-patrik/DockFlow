import type { PlacedSymbol } from './schematic';

/** Set a field on a copy of the symbol; empty custom values remove the field. */
export function withSymbolField(symbol: PlacedSymbol, name: string, value: string): PlacedSymbol {
  switch (name.toLowerCase()) {
    case 'reference':
      return { ...symbol, reference: value };
    case 'value':
      return { ...symbol, value };
    case 'footprint':
      return { ...symbol, footprint: value };
    case 'datasheet': {
      const next = { ...symbol };
      if (value && value !== '~') next.datasheet = value;
      else delete next.datasheet;
      return next;
    }
    default: {
      const fields = (symbol.fields ?? []).filter(
        (field) => field.name.toLowerCase() !== name.toLowerCase(),
      );
      if (value) {
        const existing = symbol.fields?.find(
          (field) => field.name.toLowerCase() === name.toLowerCase(),
        );
        fields.push({ name: existing?.name ?? name, value, visible: existing?.visible ?? false });
      }
      const next = { ...symbol };
      if (fields.length) next.fields = fields;
      else delete next.fields;
      return next;
    }
  }
}
