import type { BomOptions, OutputFile } from './manufacturing';
import { csvCell } from './manufacturing-csv-cell';
import type { Schematic } from './schematic';

/** Grouped BOM from the schematic (power symbols excluded, KiCad grouping). */
export function bomFile(schematic: Schematic, options: BomOptions = {}): OutputFile {
  const groups = new Map<
    string,
    { references: string[]; value: string; footprint: string; datasheet: string }
  >();
  for (const symbol of schematic.symbols) {
    if (symbol.reference.startsWith('#') || symbol.inBom === false || symbol.dnp) continue;
    const key = `${symbol.value}\0${symbol.footprint}\0${symbol.datasheet ?? ''}`;
    const group = groups.get(key) ?? {
      references: [],
      value: symbol.value,
      footprint: symbol.footprint,
      datasheet: symbol.datasheet ?? '~',
    };
    group.references.push(symbol.reference);
    groups.set(key, group);
  }
  const columns = options.columns ?? ['references', 'value', 'footprint', 'quantity'];
  const titles: Record<string, string> = {
    references: 'References',
    value: 'Value',
    footprint: 'Footprint',
    quantity: 'Quantity',
    datasheet: 'Datasheet',
  };
  const delimiter = options.format === 'tsv' ? '\t' : ',';
  const escapeCell = options.format === 'tsv' ? (v: string | number) => String(v) : csvCell;
  const rows = [...groups.values()]
    .sort((a, b) =>
      (a.references[0] ?? '').localeCompare(b.references[0] ?? '', undefined, { numeric: true }),
    )
    .map((group) => {
      const values: Record<string, string | number> = {
        references: group.references
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
          .join(', '),
        value: group.value,
        footprint: group.footprint,
        quantity: group.references.length,
        datasheet: group.datasheet,
      };
      return columns.map((column) => escapeCell(values[column] ?? '')).join(delimiter);
    });
  const header = columns.map((column) => titles[column]).join(delimiter);
  return {
    filename: options.format === 'tsv' ? 'bom.tsv' : 'bom.csv',
    content: `${[header, ...rows].join('\n')}\n`,
  };
}
