import { adjustRange } from '@dockflow/lib/sheet/adjust-range';
import { adjustSpan } from '@dockflow/lib/sheet/adjust-span';
import { quoteSheetName } from '@dockflow/lib/sheet/quote-sheet-name';
import type { SheetRange } from '@dockflow/lib/sheet/sheet-a1-range';
import { columnIndex, columnLetters } from '@dockflow/lib/sheet/sheet-model';
import {
  type AxisEdit,
  MAX_COLUMNS,
  MAX_ROWS,
  REF_PATTERN,
} from '@dockflow/lib/sheet/sheet-reference-rewrite';

function renderAdjusted(match: RegExpExecArray, edit: AxisEdit): string {
  const prefix =
    match[1] !== undefined
      ? `${quoteSheetName((match[1] as string).replace(/''/g, "'"))}!`
      : match[2] !== undefined
        ? `${match[2]}!`
        : '';
  // Whole-column reference A:A — adjusts on the column axis only.
  if (match[12] !== undefined) {
    if (edit.axis !== 'column') return match[0];
    const span = adjustSpan(
      columnIndex(match[12] as string),
      columnIndex(match[14] as string),
      0,
      MAX_ROWS - 1,
      { ...edit, bandStart: undefined, bandEnd: undefined },
    );
    if (!span) return '#REF!';
    return `${prefix}${match[11]}${columnLetters(span[0])}:${match[13]}${columnLetters(span[1])}`;
  }
  // Whole-row reference 2:2 — adjusts on the row axis only.
  if (match[16] !== undefined) {
    if (edit.axis !== 'row') return match[0];
    const span = adjustSpan(Number(match[16]) - 1, Number(match[18]) - 1, 0, MAX_COLUMNS - 1, {
      ...edit,
      bandStart: undefined,
      bandEnd: undefined,
    });
    if (!span) return '#REF!';
    return `${prefix}${match[15]}${span[0] + 1}:${match[17]}${span[1] + 1}`;
  }
  const range: SheetRange = {
    startColumn: columnIndex(match[4] as string),
    startRow: Number(match[6]) - 1,
    endColumn: match[8] ? columnIndex(match[8]) : columnIndex(match[4] as string),
    endRow: match[10] ? Number(match[10]) - 1 : Number(match[6]) - 1,
  };
  const adjusted = adjustRange(range, edit);
  if (!adjusted) return '#REF!';
  const start = `${match[3]}${columnLetters(adjusted.startColumn)}${match[5]}${adjusted.startRow + 1}`;
  if (!match[8]) return `${prefix}${start}`;
  return `${prefix}${start}:${match[7]}${columnLetters(adjusted.endColumn)}${match[9]}${adjusted.endRow + 1}`;
}

/**
 * Rewrite references to `editedSheet` in a formula under a structural
 * edit. Unqualified references belong to `currentSheet`. Deleted
 * references become `#REF!`; strings and function names are untouched.
 */
export function rewriteFormulaForEdit(
  formula: string,
  currentSheet: string,
  editedSheet: string,
  edit: AxisEdit,
): string {
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i] as string;
    if (ch === '"') {
      const end = formula.indexOf('"', i + 1);
      const stop = end === -1 ? formula.length : end + 1;
      out += formula.slice(i, stop);
      i = stop;
      continue;
    }
    const before = i === 0 ? '' : (formula[i - 1] as string);
    const match = /[A-Za-z0-9_.:]/.test(before) ? null : REF_PATTERN.exec(formula.slice(i));
    if (match) {
      const after = formula[i + match[0].length] ?? '';
      const hasPrefix = match[1] !== undefined || match[2] !== undefined;
      // A bare word with no digits/colon shape is a name, not a reference;
      // the pattern only matches reference shapes, but `LOG10(` must not
      // be read as column LOG row 10.
      if (after !== '(' && !/[A-Za-z0-9_]/.test(after)) {
        const targetSheet = hasPrefix
          ? ((match[1] as string | undefined)?.replace(/''/g, "'") ?? (match[2] as string))
          : currentSheet;
        if (targetSheet.toLowerCase() === editedSheet.toLowerCase()) {
          out += renderAdjusted(match, edit);
          i += match[0].length;
          continue;
        }
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}
