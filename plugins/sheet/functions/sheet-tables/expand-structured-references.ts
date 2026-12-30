import type { SheetWorkbook } from '../sheet-model';
import { allTables } from './all-tables';
import { readBracket } from './read-bracket';
import { resolveSpec } from './resolve-spec';
import { sameName } from './same-name';

/**
 * Expand structured references (`Table[Column]`, `Table[@Column]`,
 * `Table[#Totals]`, `[@Column]`, bare `Table`) to sheet-qualified A1
 * ranges for the calc parser. Throws Error('#REF!') on unknown
 * table/column. String literals are left untouched.
 */
export function expandStructuredReferences(
  formula: string,
  workbook: SheetWorkbook,
  sheetId: string,
  currentRow?: number,
): string {
  if (!formula.includes('[') && !allTables(workbook).length) return formula;
  const tables = allTables(workbook);
  if (!tables.length) return formula;
  const currentSheet = workbook.sheets[sheetId];
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i] as string;
    if (ch === '"') {
      let j = i + 1;
      while (j < formula.length) {
        if (formula[j] === '"') {
          if (formula[j + 1] === '"') j += 2;
          else break;
        } else j++;
      }
      out += formula.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    // Standalone [@Column] / [@[Column]] inside a table.
    if (ch === '[' && formula[i + 1] === '@') {
      const bracket = readBracket(formula, i);
      if (bracket && currentSheet && currentRow !== undefined) {
        const owner = currentSheet.tables.find(
          (t) => currentRow >= t.range.startRow && currentRow <= t.range.endRow,
        );
        if (owner) {
          out += resolveSpec(currentSheet, owner, bracket.inner, currentRow);
          i = bracket.end;
          continue;
        }
      }
      throw new Error('#REF!');
    }
    const ident = /^[A-Za-z_\\][A-Za-z0-9_.?\\]*/.exec(formula.slice(i));
    if (ident) {
      const name = ident[0];
      const after = i + name.length;
      const found = tables.find(({ table }) => sameName(table.name, name));
      if (found && formula[after] === '[') {
        const bracket = readBracket(formula, after);
        if (!bracket) throw new Error('#REF!');
        out += resolveSpec(found.sheet, found.table, bracket.inner, currentRow);
        i = bracket.end;
        continue;
      }
      if (found && formula[after] !== '(') {
        out += resolveSpec(found.sheet, found.table, '#Data', currentRow);
        i = after;
        continue;
      }
      out += name;
      i = after;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}
