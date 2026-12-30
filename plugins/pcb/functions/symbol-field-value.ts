import type { PlacedSymbol } from './schematic';

/** Field value by name (standard fields + custom, case-insensitive). */
export function symbolFieldValue(symbol: PlacedSymbol, name: string): string {
  switch (name.toLowerCase()) {
    case 'reference':
      return symbol.reference;
    case 'value':
      return symbol.value;
    case 'footprint':
      return symbol.footprint;
    case 'datasheet':
      return symbol.datasheet ?? '';
    default:
      return (
        symbol.fields?.find((field) => field.name.toLowerCase() === name.toLowerCase())?.value ?? ''
      );
  }
}
