import { bomRows } from './bom-rows';
import type { Schematic } from './schematic';
import type { BomOptions, BomRow } from './schematic-fields';

const csvCell = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/** BOM file (CSV/TSV) for a preset, variant-aware. */
export function variantBomFile(
  schematic: Schematic,
  options: BomOptions = {},
): { filename: string; content: string; rows: BomRow[]; dnp: string[] } {
  const { preset, rows, dnp } = bomRows(schematic, options);
  const delimiter = options.format === 'tsv' ? '\t' : ',';
  const escapeCell = options.format === 'tsv' ? (value: string) => value : csvCell;
  const lines = [
    preset.columns.join(delimiter),
    ...rows.map((row) =>
      preset.columns.map((column) => escapeCell(row.values[column] ?? '')).join(delimiter),
    ),
  ];
  const suffix = options.variant ? `-${options.variant.name.replaceAll(/[^\w-]+/g, '_')}` : '';
  return {
    filename: `bom-${preset.id}${suffix}.${options.format === 'tsv' ? 'tsv' : 'csv'}`,
    content: `${lines.join('\n')}\n`,
    rows,
    dnp,
  };
}
