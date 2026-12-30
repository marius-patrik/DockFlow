import type { Schematic } from './schematic';
import type { FieldChange, FieldEdit } from './schematic-fields';
import { symbolFieldValue } from './symbol-field-value';
import { withSymbolField } from './with-symbol-field';

/** Bulk field edit incl. regex replace; returns the new schematic + change list. */
export function bulkEditFields(
  schematic: Schematic,
  edits: FieldEdit[],
): { schematic: Schematic; changes: FieldChange[] } {
  const changes: FieldChange[] = [];
  let symbols = schematic.symbols;
  for (const edit of edits) {
    if (!edit.field.trim()) throw new Error('Field name is empty');
    const pattern = edit.find ? new RegExp(edit.find, 'g') : undefined;
    symbols = symbols.map((symbol) => {
      if (edit.references && !edit.references.includes(symbol.reference)) return symbol;
      if (
        edit.onlyWhere &&
        symbolFieldValue(symbol, edit.onlyWhere.field) !== edit.onlyWhere.value
      ) {
        return symbol;
      }
      const from = symbolFieldValue(symbol, edit.field);
      const to = pattern ? from.replace(pattern, edit.value) : edit.value;
      if (to === from) return symbol;
      changes.push({ reference: symbol.reference, field: edit.field, from, to });
      return withSymbolField(symbol, edit.field, to);
    });
  }
  return { schematic: { ...schematic, symbols }, changes };
}
