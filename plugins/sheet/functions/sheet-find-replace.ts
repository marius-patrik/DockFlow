import {
  columnIndex,
  columnLetters,
  type SheetCell,
  type SheetWorkbook,
  type SheetWorksheet,
} from './sheet-model';

/**
 * Find & Replace, Go To and Go To Special engine
 * (.agents/notes/requirements/sheet-find-replace.md). Pure over the workbook model; the
 * server procedures run it, the panel renders results.
 */

export interface SheetFindOptions {
  query: string;
  matchCase?: boolean | undefined;
  entireCell?: boolean | undefined;
  lookIn?: 'values' | 'formulas' | undefined;
  sheetName?: string | undefined;
  searchBy?: 'rows' | 'columns' | undefined;
  limit?: number | undefined;
}

export interface SheetFindHit {
  sheet: string;
  ref: string;
  row: number;
  column: number;
  text: string;
  formula: boolean;
}

export function cellRef(row: number, column: number): string {
  return `${columnLetters(column)}${row + 1}`;
}

/** Excel wildcard pattern (* ? with ~ escapes) to RegExp source. */
export function wildcardSource(query: string): string {
  let out = '';
  for (let i = 0; i < query.length; i++) {
    const ch = query[i] ?? '';
    if (ch === '~' && i + 1 < query.length && '*?~'.includes(query[i + 1] ?? '')) {
      out += escapeRegExp(query[i + 1] ?? '');
      i++;
    } else if (ch === '*') out += '.*';
    else if (ch === '?') out += '.';
    else out += escapeRegExp(ch);
  }
  return out;
}

function escapeRegExp(ch: string): string {
  return /[.*+?^${}()|[\]\\]/.test(ch) ? `\\${ch}` : ch;
}

function matcher(options: SheetFindOptions): RegExp {
  const source = wildcardSource(options.query);
  return new RegExp(options.entireCell ? `^${source}$` : source, options.matchCase ? '' : 'i');
}

function cellText(cell: SheetCell, lookIn: 'values' | 'formulas'): string | null {
  if (lookIn === 'formulas' && cell.f) return cell.f.startsWith('=') ? cell.f : `=${cell.f}`;
  if (cell.v === undefined || cell.v === null) return null;
  return String(cell.v);
}

interface LocatedCell {
  sheet: SheetWorksheet;
  row: number;
  column: number;
  cell: SheetCell;
}

function* locatedCells(
  workbook: SheetWorkbook,
  sheetName?: string | undefined,
): Generator<LocatedCell> {
  for (const sheetId of workbook.sheetOrder) {
    const sheet = workbook.sheets[sheetId];
    if (!sheet || (sheetName && sheet.name !== sheetName)) continue;
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, cell] of Object.entries(cols)) {
        yield { sheet, row: Number(rowKey), column: Number(colKey), cell };
      }
    }
  }
}

export function findInWorkbook(workbook: SheetWorkbook, options: SheetFindOptions): SheetFindHit[] {
  if (!options.query) return [];
  const re = matcher(options);
  const lookIn = options.lookIn ?? 'values';
  const hits: SheetFindHit[] = [];
  for (const { sheet, row, column, cell } of locatedCells(workbook, options.sheetName)) {
    const text = cellText(cell, lookIn);
    if (text === null || !re.test(text)) continue;
    hits.push({
      sheet: sheet.name,
      ref: cellRef(row, column),
      row,
      column,
      text,
      formula: Boolean(cell.f),
    });
  }
  const sheetRank = new Map(workbook.sheetOrder.map((id, i) => [workbook.sheets[id]?.name, i]));
  hits.sort((a, b) => {
    const bySheet = (sheetRank.get(a.sheet) ?? 0) - (sheetRank.get(b.sheet) ?? 0);
    if (bySheet !== 0) return bySheet;
    return options.searchBy === 'columns'
      ? a.column - b.column || a.row - b.row
      : a.row - b.row || a.column - b.column;
  });
  return hits.slice(0, options.limit ?? 5000);
}

export interface SheetReplaceResult {
  workbook: SheetWorkbook;
  replaced: number;
}

/**
 * Replace in values or formulas. Wildcards match for find; replacement
 * substitutes the matched span (Excel behaviour for * / ? patterns).
 * `onlyRef` ("Sheet!A1" or "A1" with sheetName) replaces one cell.
 */
export function replaceInWorkbook(
  workbook: SheetWorkbook,
  options: SheetFindOptions & { replacement: string; onlyRef?: string | undefined },
): SheetReplaceResult {
  if (!options.query) return { workbook, replaced: 0 };
  const lookIn = options.lookIn ?? 'values';
  const global = new RegExp(
    options.entireCell ? `^${wildcardSource(options.query)}$` : wildcardSource(options.query),
    options.matchCase ? 'g' : 'gi',
  );
  const only = options.onlyRef ? resolveGoTo(workbook, options.onlyRef) : null;
  const next: SheetWorkbook = structuredClone(workbook);
  let replaced = 0;
  for (const { sheet, row, column, cell } of locatedCells(next, options.sheetName)) {
    if (
      only &&
      (sheet.name !== only.sheet ||
        row !== only.range.startRow ||
        column !== only.range.startColumn)
    )
      continue;
    const text = cellText(cell, lookIn);
    if (text === null) continue;
    global.lastIndex = 0;
    if (!global.test(text)) continue;
    global.lastIndex = 0;
    const updated = text.replace(global, options.replacement);
    if (lookIn === 'formulas' && cell.f) {
      cell.f = updated.startsWith('=') ? updated.slice(1) : updated;
    } else if (
      typeof cell.v === 'number' &&
      updated.trim() !== '' &&
      Number.isFinite(Number(updated))
    ) {
      cell.v = Number(updated);
    } else if (typeof cell.v === 'boolean' && /^(true|false)$/i.test(updated.trim())) {
      cell.v = updated.trim().toLowerCase() === 'true';
    } else {
      cell.v = updated;
      if (cell.t === 2 || cell.t === 3) cell.t = 1;
    }
    replaced++;
  }
  return { workbook: next, replaced };
}

export interface SheetGoToTarget {
  sheet: string;
  range: { startRow: number; startColumn: number; endRow: number; endColumn: number };
  ref: string;
}

const REF_RE = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})(?::\$?([A-Za-z]{1,3})\$?(\d{1,7}))?$/;

function parseRef(text: string): SheetGoToTarget['range'] | null {
  const m = REF_RE.exec(text.trim());
  if (!m) return null;
  const startColumn = columnIndex(m[1] ?? '');
  const startRow = Number(m[2]) - 1;
  const endColumn = m[3] ? columnIndex(m[3]) : startColumn;
  const endRow = m[4] ? Number(m[4]) - 1 : startRow;
  if (startRow < 0 || endRow < 0) return null;
  return {
    startRow: Math.min(startRow, endRow),
    startColumn: Math.min(startColumn, endColumn),
    endRow: Math.max(startRow, endRow),
    endColumn: Math.max(startColumn, endColumn),
  };
}

function rangeRef(range: SheetGoToTarget['range']): string {
  const start = cellRef(range.startRow, range.startColumn);
  const end = cellRef(range.endRow, range.endColumn);
  return start === end ? start : `${start}:${end}`;
}

function sheetByName(workbook: SheetWorkbook, name: string): SheetWorksheet | undefined {
  return workbook.sheetOrder
    .map((id) => workbook.sheets[id])
    .find((s) => s && s.name.toLowerCase() === name.toLowerCase());
}

/** Resolve "A1", "A1:B2", "Sheet2!A1", "'My Sheet'!A1:B2" or a defined name. */
export function resolveGoTo(workbook: SheetWorkbook, target: string): SheetGoToTarget | null {
  const text = target.trim();
  if (!text) return null;
  const bang = text.lastIndexOf('!');
  if (bang > 0) {
    let sheetName = text.slice(0, bang);
    if (sheetName.startsWith("'") && sheetName.endsWith("'"))
      sheetName = sheetName.slice(1, -1).replace(/''/g, "'");
    const sheet = sheetByName(workbook, sheetName);
    const range = parseRef(text.slice(bang + 1));
    if (sheet && range) return { sheet: sheet.name, range, ref: rangeRef(range) };
    return null;
  }
  const range = parseRef(text);
  if (range) {
    const first = workbook.sheets[workbook.sheetOrder[0] ?? ''];
    if (first) return { sheet: first.name, range, ref: rangeRef(range) };
  }
  const defined = workbook.definedNames.find((d) => d.name.toLowerCase() === text.toLowerCase());
  if (defined) return resolveGoTo(workbook, defined.refersTo.replace(/^=/, ''));
  return null;
}

export type SheetGoToSpecialKind =
  | 'constants'
  | 'formulas'
  | 'blanks'
  | 'lastCell'
  | 'currentRegion'
  | 'rowDifferences'
  | 'columnDifferences'
  | 'precedents'
  | 'dependents'
  | 'conditionalFormats'
  | 'dataValidation';

export type SheetCellTypeFilter = 'number' | 'text' | 'logical' | 'error';

const ERROR_VALUES = new Set([
  '#DIV/0!',
  '#N/A',
  '#NAME?',
  '#NULL!',
  '#NUM!',
  '#REF!',
  '#VALUE!',
  '#GETTING_DATA',
]);

function cellType(cell: SheetCell): SheetCellTypeFilter | null {
  if (cell.v === undefined || cell.v === null || cell.v === '') return null;
  if (typeof cell.v === 'number') return 'number';
  if (typeof cell.v === 'boolean') return 'logical';
  if (ERROR_VALUES.has(String(cell.v))) return 'error';
  return 'text';
}

function usedRange(sheet: SheetWorksheet): SheetGoToTarget['range'] | null {
  let maxRow = -1;
  let maxColumn = -1;
  for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
    for (const colKey of Object.keys(cols)) {
      maxRow = Math.max(maxRow, Number(rowKey));
      maxColumn = Math.max(maxColumn, Number(colKey));
    }
  }
  if (maxRow < 0) return null;
  return { startRow: 0, startColumn: 0, endRow: maxRow, endColumn: maxColumn };
}

function formulaRefs(
  formula: string,
): { sheet?: string | undefined; range: SheetGoToTarget['range'] }[] {
  const out: { sheet?: string | undefined; range: SheetGoToTarget['range'] }[] = [];
  const re =
    /(?:('(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_.]*)!)?\$?([A-Za-z]{1,3})\$?(\d{1,7})(?::\$?([A-Za-z]{1,3})\$?(\d{1,7}))?/g;
  for (const m of formula.replace(/"[^"]*"/g, '""').matchAll(re)) {
    // Skip function names like LOG10( — a ref is never followed by "(".
    const after = formula[m.index + m[0].length];
    if (after === '(') continue;
    const range = parseRef(m[0].slice(m[0].lastIndexOf('!') + 1));
    if (!range) continue;
    out.push({
      sheet: m[1]?.replace(/^'|'$/g, '').replace(/''/g, "'"),
      range,
    });
  }
  return out;
}

export interface SheetGoToSpecialResult {
  sheet: string;
  refs: string[];
  range?: SheetGoToTarget['range'] | undefined;
}

export function goToSpecial(
  workbook: SheetWorkbook,
  options: {
    kind: SheetGoToSpecialKind;
    sheetName?: string | undefined;
    ref?: string | undefined;
    types?: SheetCellTypeFilter[] | undefined;
  },
): SheetGoToSpecialResult {
  const sheet =
    (options.sheetName && sheetByName(workbook, options.sheetName)) ||
    workbook.sheets[workbook.sheetOrder[0] ?? ''];
  if (!sheet) return { sheet: '', refs: [] };
  const anchor = options.ref
    ? (parseRef(options.ref) ?? { startRow: 0, startColumn: 0, endRow: 0, endColumn: 0 })
    : { startRow: 0, startColumn: 0, endRow: 0, endColumn: 0 };
  const refs: string[] = [];
  const push = (row: number, column: number) => refs.push(cellRef(row, column));
  const sortRefs = () =>
    refs.sort((a, b) => {
      const pa = parseRef(a)!;
      const pb = parseRef(b)!;
      return pa.startRow - pb.startRow || pa.startColumn - pb.startColumn;
    });

  switch (options.kind) {
    case 'constants':
    case 'formulas': {
      for (const { row, column, cell } of locatedCells(workbook, sheet.name)) {
        const isFormula = Boolean(cell.f);
        if (options.kind === 'formulas' ? !isFormula : isFormula) continue;
        const type = cellType(cell);
        if (!type) continue;
        if (options.types?.length && !options.types.includes(type)) continue;
        push(row, column);
      }
      break;
    }
    case 'blanks': {
      const used = usedRange(sheet);
      if (used)
        for (let r = used.startRow; r <= used.endRow; r++)
          for (let c = used.startColumn; c <= used.endColumn; c++) {
            const cell = sheet.cellData[String(r)]?.[String(c)];
            if (!cell || cell.v === undefined || cell.v === null || cell.v === '') push(r, c);
          }
      break;
    }
    case 'lastCell': {
      const used = usedRange(sheet);
      if (used) push(used.endRow, used.endColumn);
      return { sheet: sheet.name, refs, range: used ?? undefined };
    }
    case 'currentRegion': {
      // Expand from the anchor while bordering rows/columns hold data.
      let { startRow, startColumn, endRow, endColumn } = anchor;
      const rowHas = (r: number, c0: number, c1: number) =>
        Object.keys(sheet.cellData[String(r)] ?? {}).some(
          (c) => Number(c) >= c0 && Number(c) <= c1,
        );
      const colHas = (c: number, r0: number, r1: number) =>
        Object.entries(sheet.cellData).some(
          ([r, cols]) =>
            Number(r) >= r0 &&
            Number(r) <= r1 &&
            typeof cols === 'object' &&
            cols !== null &&
            String(c) in cols,
        );
      let grew = true;
      while (grew) {
        grew = false;
        if (startRow > 0 && rowHas(startRow - 1, startColumn, endColumn)) {
          startRow--;
          grew = true;
        }
        if (rowHas(endRow + 1, startColumn, endColumn)) {
          endRow++;
          grew = true;
        }
        if (startColumn > 0 && colHas(startColumn - 1, startRow, endRow)) {
          startColumn--;
          grew = true;
        }
        if (colHas(endColumn + 1, startRow, endRow)) {
          endColumn++;
          grew = true;
        }
      }
      const range = { startRow, startColumn, endRow, endColumn };
      return { sheet: sheet.name, refs: [rangeRef(range)], range };
    }
    case 'rowDifferences':
    case 'columnDifferences': {
      const used = usedRange(sheet);
      if (used) {
        if (options.kind === 'rowDifferences') {
          const base = sheet.cellData[String(anchor.startRow)]?.[String(anchor.startColumn)]?.v;
          for (let c = used.startColumn; c <= used.endColumn; c++) {
            if (c === anchor.startColumn) continue;
            if (sheet.cellData[String(anchor.startRow)]?.[String(c)]?.v !== base)
              push(anchor.startRow, c);
          }
        } else {
          const base = sheet.cellData[String(anchor.startRow)]?.[String(anchor.startColumn)]?.v;
          for (let r = used.startRow; r <= used.endRow; r++) {
            if (r === anchor.startRow) continue;
            if (sheet.cellData[String(r)]?.[String(anchor.startColumn)]?.v !== base)
              push(r, anchor.startColumn);
          }
        }
      }
      break;
    }
    case 'precedents': {
      const cell = sheet.cellData[String(anchor.startRow)]?.[String(anchor.startColumn)];
      if (cell?.f)
        for (const { sheet: refSheet, range } of formulaRefs(cell.f)) {
          if (refSheet && refSheet.toLowerCase() !== sheet.name.toLowerCase()) {
            refs.push(`${refSheet}!${rangeRef(range)}`);
          } else {
            for (let r = range.startRow; r <= range.endRow && refs.length < 5000; r++)
              for (let c = range.startColumn; c <= range.endColumn && refs.length < 5000; c++)
                push(r, c);
          }
        }
      break;
    }
    case 'dependents': {
      for (const { sheet: s, row, column, cell } of locatedCells(workbook)) {
        if (!cell.f) continue;
        const hit = formulaRefs(cell.f).some(({ sheet: refSheet, range }) => {
          const targetSheet = refSheet ?? s.name;
          return (
            targetSheet.toLowerCase() === sheet.name.toLowerCase() &&
            anchor.startRow >= range.startRow &&
            anchor.startRow <= range.endRow &&
            anchor.startColumn >= range.startColumn &&
            anchor.startColumn <= range.endColumn
          );
        });
        if (hit)
          refs.push(
            s.name === sheet.name ? cellRef(row, column) : `${s.name}!${cellRef(row, column)}`,
          );
      }
      return { sheet: sheet.name, refs };
    }
    case 'conditionalFormats':
    case 'dataValidation': {
      const rules =
        options.kind === 'conditionalFormats' ? sheet.conditionalFormats : sheet.dataValidations;
      const seen = new Set<string>();
      for (const rule of rules)
        for (let r = rule.range.startRow; r <= rule.range.endRow; r++)
          for (let c = rule.range.startColumn; c <= rule.range.endColumn; c++) {
            const ref = cellRef(r, c);
            if (!seen.has(ref)) {
              seen.add(ref);
              refs.push(ref);
            }
          }
      break;
    }
  }
  sortRefs();
  return { sheet: sheet.name, refs: refs.slice(0, 5000) };
}
