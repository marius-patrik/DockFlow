import type { Schematic } from './schematic';
import { schematicFieldNames } from './schematic-field-names';
import type { FieldsTableRow } from './schematic-fields';
import { symbolFieldValue } from './symbol-field-value';

/** Spreadsheet model: one row per symbol (power symbols included, flagged by `#`). */
export function fieldsTable(schematic: Schematic): { columns: string[]; rows: FieldsTableRow[] } {
  const columns = schematicFieldNames(schematic);
  const rows = schematic.symbols.map((symbol) => ({
    uuid: symbol.uuid,
    reference: symbol.reference,
    libId: symbol.libId,
    values: Object.fromEntries(columns.map((column) => [column, symbolFieldValue(symbol, column)])),
    dnp: symbol.dnp ?? false,
    inBom: symbol.inBom !== false,
    onBoard: symbol.onBoard !== false,
    excludeFromSim: symbol.excludeFromSim ?? false,
  }));
  rows.sort((a, b) => a.reference.localeCompare(b.reference, undefined, { numeric: true }));
  return { columns, rows };
}
