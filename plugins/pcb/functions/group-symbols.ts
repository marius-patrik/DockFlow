import type { Schematic } from './schematic';
import type { SymbolGroup } from './schematic-fields';
import { symbolFieldValue } from './symbol-field-value';

/**
 * Group symbols by field values (default Value+Footprint, KiCad's BOM
 * grouping). Power/`#` symbols and in_bom=no symbols are excluded.
 */
export function groupSymbols(
  schematic: Schematic,
  groupBy: string[] = ['Value', 'Footprint'],
): SymbolGroup[] {
  const groups = new Map<string, SymbolGroup>();
  for (const symbol of schematic.symbols) {
    if (symbol.reference.startsWith('#') || symbol.inBom === false) continue;
    const values = Object.fromEntries(
      groupBy.map((field) => [field, symbolFieldValue(symbol, field)]),
    );
    const key = groupBy.map((field) => values[field]).join('\0');
    const group = groups.get(key) ?? { key, values, references: [], quantity: 0 };
    group.references.push(symbol.reference);
    group.quantity = group.references.length;
    groups.set(key, group);
  }
  const sorted = [...groups.values()];
  for (const group of sorted) {
    group.references.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }
  sorted.sort((a, b) =>
    (a.references[0] ?? '').localeCompare(b.references[0] ?? '', undefined, { numeric: true }),
  );
  return sorted;
}
