import type { SheetRange } from './sheet-a1-range';
import { columnIndex, columnLetters, type SheetWorkbook, type SheetWorksheet } from './sheet-model';

const MAX_ROWS = 1_048_576;
const MAX_COLUMNS = 16_384;

/** Quote a sheet name for use as a formula prefix when needed. */
export function quoteSheetName(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

const REF_PATTERN =
  /^(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_.]*))?!?(?:(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?|(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})|(\$?)(\d+):(\$?)(\d+))/;

/**
 * Rewrite `oldName!` prefixes to `newName!` in a formula (sheet rename /
 * copy self-references). Quoted strings are untouched.
 */
export function renameSheetReferences(formula: string, oldName: string, newName: string): string {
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
    if (match && (match[1] !== undefined || match[2] !== undefined)) {
      const target = (match[1] as string | undefined)?.replace(/''/g, "'") ?? (match[2] as string);
      if (target.toLowerCase() === oldName.toLowerCase()) {
        const rest = match[0].slice(match[0].indexOf('!') + 1);
        out += `${quoteSheetName(newName)}!${rest}`;
        i += match[0].length;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Reference rewriting                                                 */
/* ------------------------------------------------------------------ */

export interface AxisEdit {
  axis: 'row' | 'column';
  kind: 'insert' | 'delete';
  /** Zero-based first inserted/deleted row or column. */
  at: number;
  count: number;
  /** Band on the other axis for insert/delete-cells; undefined = all. */
  bandStart?: number | undefined;
  bandEnd?: number | undefined;
}

/**
 * Adjust one axis span [start, end] under an edit. Returns the new span,
 * or null when the span was deleted entirely. `otherStart`/`otherEnd`
 * are the span's coordinates on the other axis (band test for
 * insert/delete-cells: endpoints move only inside the band, a range
 * expands only when the band covers its whole other-axis span).
 */
export function adjustSpan(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
  edit: AxisEdit,
): [number, number] | null {
  const inBand = (other: number) =>
    edit.bandStart === undefined || (other >= edit.bandStart && other <= (edit.bandEnd as number));
  const coversBand =
    edit.bandStart === undefined ||
    (otherStart >= edit.bandStart && otherEnd <= (edit.bandEnd as number));
  if (edit.kind === 'insert') {
    const newStart = start >= edit.at && inBand(otherStart) ? start + edit.count : start;
    let newEnd = end;
    if (end >= edit.at) {
      if (start >= edit.at) newEnd = inBand(otherEnd) ? end + edit.count : end;
      else if (coversBand) newEnd = end + edit.count;
    }
    return [newStart, newEnd];
  }
  const deleteEnd = edit.at + edit.count - 1;
  const shift = (value: number, other: number, isStart: boolean): number | null => {
    if (!inBand(other)) return value;
    if (value < edit.at) return value;
    if (value > deleteEnd) return value - edit.count;
    // Inside the deleted band.
    if (start === end) return null;
    return isStart ? edit.at : edit.at - 1;
  };
  const newStart = shift(start, otherStart, true);
  const newEnd = shift(end, otherEnd, false);
  if (newStart === null || newEnd === null || newEnd < newStart) return null;
  return [newStart, newEnd];
}

/** Adjust a cell range under an edit; null when deleted entirely. */
export function adjustRange(range: SheetRange, edit: AxisEdit): SheetRange | null {
  if (edit.axis === 'row') {
    const rows = adjustSpan(range.startRow, range.endRow, range.startColumn, range.endColumn, edit);
    if (!rows) return null;
    return { ...range, startRow: rows[0], endRow: rows[1] };
  }
  const cols = adjustSpan(range.startColumn, range.endColumn, range.startRow, range.endRow, edit);
  if (!cols) return null;
  return { ...range, startColumn: cols[0], endColumn: cols[1] };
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

/** Rewrite every reference to the edited sheet across the workbook. */
export function rewriteWorkbookReferences(
  workbook: SheetWorkbook,
  editedSheet: SheetWorksheet,
  edit: AxisEdit,
): void {
  for (const sheet of Object.values(workbook.sheets)) {
    for (const cols of Object.values(sheet.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = rewriteFormulaForEdit(cell.f, sheet.name, editedSheet.name, edit);
      }
    }
  }
  for (const defined of workbook.definedNames) {
    const scope = defined.scopeSheetId ? workbook.sheets[defined.scopeSheetId]?.name : undefined;
    defined.refersTo = rewriteFormulaForEdit(defined.refersTo, scope ?? '', editedSheet.name, edit);
  }
  // Ranges living on the edited sheet itself.
  editedSheet.mergeData = editedSheet.mergeData
    .map((merge) => adjustRange(merge, edit))
    .filter((merge): merge is SheetRange => merge !== null);
  editedSheet.conditionalFormats = editedSheet.conditionalFormats
    .map((rule) => {
      const range = adjustRange(rule.range, edit);
      if (!range) return null;
      return {
        ...rule,
        range,
        formulae: rule.formulae.map((f) =>
          rewriteFormulaForEdit(f, editedSheet.name, editedSheet.name, edit),
        ),
      };
    })
    .filter((rule): rule is NonNullable<typeof rule> => rule !== null);
  editedSheet.dataValidations = editedSheet.dataValidations
    .map((rule) => {
      const range = adjustRange(rule.range, edit);
      if (!range) return null;
      return {
        ...rule,
        range,
        formulae: rule.formulae.map((f) =>
          rewriteFormulaForEdit(f, editedSheet.name, editedSheet.name, edit),
        ),
      };
    })
    .filter((rule): rule is NonNullable<typeof rule> => rule !== null);
  // Bound Table objects (slice 13) move/expand/shrink with the edit;
  // column edits keep columns[] in sync with the new width.
  editedSheet.tables = (editedSheet.tables ?? [])
    .map((table) => {
      const range = adjustRange(table.range, edit);
      if (!range) return null;
      const width = range.endColumn - range.startColumn + 1;
      const columns = table.columns.slice(0, width);
      while (columns.length < width) columns.push({ name: `Column${columns.length + 1}` });
      return { ...table, range, columns };
    })
    .filter((table): table is NonNullable<typeof table> => table !== null);
  if (editedSheet.autoFilter) {
    const range = adjustRange(editedSheet.autoFilter.range, edit);
    if (!range) delete editedSheet.autoFilter;
    else {
      editedSheet.autoFilter = {
        range,
        criteria: editedSheet.autoFilter.criteria
          .map((criterion) => {
            if (edit.axis !== 'column') return criterion;
            const span = adjustSpan(
              criterion.column,
              criterion.column,
              range.startRow,
              range.endRow,
              edit,
            );
            return span ? { ...criterion, column: span[0] } : null;
          })
          .filter((criterion): criterion is NonNullable<typeof criterion> => criterion !== null),
      };
    }
  }
  if (editedSheet.freeze && edit.bandStart === undefined) {
    const freeze = editedSheet.freeze;
    if (edit.axis === 'row' && freeze.ySplit > edit.at) {
      freeze.ySplit =
        edit.kind === 'insert'
          ? freeze.ySplit + edit.count
          : Math.max(0, freeze.ySplit - edit.count);
      freeze.startRow = freeze.ySplit;
    }
    if (edit.axis === 'column' && freeze.xSplit > edit.at) {
      freeze.xSplit =
        edit.kind === 'insert'
          ? freeze.xSplit + edit.count
          : Math.max(0, freeze.xSplit - edit.count);
      freeze.startColumn = freeze.xSplit;
    }
  }
}
