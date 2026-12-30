import { applyVariant } from './apply-variant';
import { dnpReferences } from './dnp-references';
import type { PlacedSymbol, Schematic } from './schematic';
import {
  BOM_PRESETS,
  type BomOptions,
  type BomPreset,
  type BomRow,
  PROCUREMENT_FIELDS,
} from './schematic-fields';
import { symbolFieldValue } from './symbol-field-value';

/**
 * Variant-aware grouped BOM rows. Grouping key is Value+Footprint plus
 * any procurement identity present (MPN/LCSC/Supplier Part) so distinct
 * orderable parts never merge; DNP follows the preset (omit or mark).
 */
export function bomRows(
  schematic: Schematic,
  options: BomOptions = {},
): { preset: BomPreset; rows: BomRow[]; dnp: string[] } {
  const preset =
    BOM_PRESETS.find((candidate) => candidate.id === options.preset) ?? BOM_PRESETS[0]!;
  const effective = options.variant ? applyVariant(schematic, options.variant) : schematic;
  const identityFields = ['MPN', 'LCSC', 'Supplier Part', ...(options.groupByFields ?? [])];
  const groups = new Map<string, BomRow & { symbols: PlacedSymbol[] }>();
  for (const symbol of effective.symbols) {
    if (symbol.reference.startsWith('#') || symbol.inBom === false) continue;
    const dnp = symbol.dnp ?? false;
    if (dnp && preset.dnp === 'omit') continue;
    const key = [
      symbol.value,
      symbol.footprint,
      dnp ? 'dnp' : 'pop',
      ...identityFields.map((field) => symbolFieldValue(symbol, field)),
    ].join('\0');
    const group = groups.get(key) ?? {
      references: [],
      quantity: 0,
      values: {},
      dnp,
      symbols: [],
    };
    group.references.push(symbol.reference);
    group.symbols.push(symbol);
    group.quantity = group.references.length;
    groups.set(key, group);
  }
  const rows = [...groups.values()]
    .map((group) => {
      group.references.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const first = group.symbols[0]!;
      const values: Record<string, string> = {
        References: group.references.join(', '),
        Designator: group.references.join(','),
        Comment: first.value,
        Value: first.value,
        Footprint: first.footprint,
        Quantity: String(group.quantity),
        Datasheet: first.datasheet ?? '',
        DNP: group.dnp ? 'DNP' : '',
        Type: group.dnp ? 'DNP' : 'SMD',
        'LCSC Part #': symbolFieldValue(first, 'LCSC'),
      };
      for (const field of [...PROCUREMENT_FIELDS, ...(options.groupByFields ?? [])]) {
        values[field] = symbolFieldValue(first, field);
      }
      return { references: group.references, quantity: group.quantity, values, dnp: group.dnp };
    })
    .sort((a, b) =>
      (a.references[0] ?? '').localeCompare(b.references[0] ?? '', undefined, { numeric: true }),
    );
  rows.forEach((row, index) => {
    row.values.Item = String(index + 1);
  });
  return { preset, rows, dnp: dnpReferences(effective) };
}
