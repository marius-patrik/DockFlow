import type { FieldsTableRow } from './parsed-pin';
import type { EditableSymbol } from './symbol-editor-types';

/** Symbol fields table across a whole library. */
export function fieldsTable(symbols: EditableSymbol[]): FieldsTableRow[] {
  return symbols.map((symbol) => ({
    libId: symbol.libId,
    reference: symbol.referencePrefix,
    value: symbol.name,
    footprint: symbol.footprint,
    datasheet: symbol.datasheet,
    description: symbol.description,
    keywords: symbol.keywords,
    pinCount: symbol.pins.length,
  }));
}
