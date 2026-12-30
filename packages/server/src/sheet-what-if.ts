import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  columnIndex,
  columnLetters,
  type SheetScenario,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { type CellValue, SheetCalculator, withComputedValues } from './sheet-calc';

/**
 * Data > What-If Analysis, Consolidate and Flash Fill (slice 20,
 * .agents/notes/requirements/sheet-what-if.md). All processing server-side; the client
 * renders inputs and the returned workbook/stats.
 */

export interface ParsedRef {
  sheetId: string;
  sheetName: string;
  row: number;
  col: number;
  ref: string;
}

/** Parse `Sheet1!B2`, `'My Sheet'!B2` or bare `B2` (first sheet). */
export function parseSheetRef(workbook: SheetWorkbook, input: string): ParsedRef {
  const match = /^(?:'((?:[^']|'')+)'|([A-Za-z0-9_.-]+))?!?\$?([A-Za-z]{1,3})\$?([0-9]+)$/.exec(
    input.trim(),
  );
  if (!match) throw new Error(`Invalid cell reference: ${input}`);
  const sheetName = (match[1]?.replace(/''/g, "'") ?? match[2]) as string | undefined;
  const col = columnIndex(match[3] as string);
  const row = Number(match[4]) - 1;
  if (row < 0 || col < 0 || col > 16383) throw new Error(`Cell out of range: ${input}`);
  const sheetId = sheetName
    ? workbook.sheetOrder.find(
        (id) => workbook.sheets[id]?.name.toLowerCase() === sheetName.toLowerCase(),
      )
    : workbook.sheetOrder[0];
  if (!sheetId || !workbook.sheets[sheetId]) throw new Error(`Unknown sheet: ${sheetName}`);
  return {
    sheetId,
    sheetName: workbook.sheets[sheetId].name,
    row,
    col,
    ref: `${columnLetters(col)}${row + 1}`,
  };
}

function cellAt(workbook: SheetWorkbook, at: ParsedRef) {
  return workbook.sheets[at.sheetId]?.cellData[String(at.row)]?.[String(at.col)];
}

function writeCell(
  workbook: SheetWorkbook,
  at: ParsedRef,
  cell: { v?: CellValue; f?: string },
): void {
  const sheet = workbook.sheets[at.sheetId];
  if (!sheet) throw new Error(`Unknown sheet: ${at.sheetName}`);
  sheet.cellData[String(at.row)] ??= {};
  const rowData = sheet.cellData[String(at.row)] as Record<string, { v?: CellValue; f?: string }>;
  const existing = rowData[String(at.col)] ?? {};
  rowData[String(at.col)] = { ...existing, ...cell };
  if (cell.f === undefined && 'v' in cell) {
    delete rowData[String(at.col)]?.f;
  }
}

/** Evaluate one cell on a workbook copy with overrides applied. */
function evaluateWith(
  workbook: SheetWorkbook,
  overrides: { at: ParsedRef; value: number }[],
  target: ParsedRef,
): number {
  const copy = structuredClone(workbook);
  for (const override of overrides) writeCell(copy, override.at, { v: override.value });
  const value = new SheetCalculator(copy).cellValue(target.sheetId, target.row, target.col);
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${target.sheetName}!${target.ref} did not evaluate to a number`);
  }
  return value;
}

export interface GoalSeekResult {
  workbook: SheetWorkbook;
  found: boolean;
  iterations: number;
  changingValue: number;
  resultValue: number;
  targetValue: number;
}

/** Excel Goal Seek: set cell -> to value, by changing cell (secant). */
export function goalSeek(
  workbook: SheetWorkbook,
  input: { setCell: string; toValue: number; byChangingCell: string },
): GoalSeekResult {
  const setAt = parseSheetRef(workbook, input.setCell);
  const changeAt = parseSheetRef(workbook, input.byChangingCell);
  if (!cellAt(workbook, setAt)?.f) throw new Error('Set cell must contain a formula');
  if (cellAt(workbook, changeAt)?.f) throw new Error('Changing cell must not contain a formula');
  if (!Number.isFinite(input.toValue)) throw new Error('Goal Seek target must be a finite number');
  const start = cellAt(workbook, changeAt)?.v;
  const originalValue = typeof start === 'number' ? start : 0;
  let x0 = originalValue;
  const f = (x: number) =>
    evaluateWith(workbook, [{ at: changeAt, value: x }], setAt) - input.toValue;
  const tolerance = 1e-9 * Math.max(1, Math.abs(input.toValue));
  let f0 = f(x0);
  const originalResult = f0 + input.toValue;
  // Already at the target: report success without touching the changing
  // cell (a secant step from here would move it for no reason).
  if (Math.abs(f0) <= tolerance) {
    return {
      workbook: withComputedValues(structuredClone(workbook)),
      found: true,
      iterations: 0,
      changingValue: x0,
      resultValue: f0 + input.toValue,
      targetValue: input.toValue,
    };
  }
  let x1 = x0 === 0 ? 1 : x0 * 1.01 + 0.01;
  let f1 = f(x1);
  let iterations = 0;
  while (Math.abs(f1) > tolerance && iterations < 100) {
    iterations += 1;
    const slope = f1 - f0;
    if (slope === 0 || !Number.isFinite(slope)) break;
    const next = x1 - (f1 * (x1 - x0)) / slope;
    if (!Number.isFinite(next)) break;
    x0 = x1;
    f0 = f1;
    x1 = next;
    f1 = f(x1);
  }
  const found = Math.abs(f1) <= Math.max(tolerance, 1e-7 * Math.max(1, Math.abs(input.toValue)));
  const copy = structuredClone(workbook);
  // Only a found solution is written back: callers apply the returned
  // workbook unconditionally, so a failed seek must not move the
  // changing cell to the last (wrong) secant iterate.
  if (found) writeCell(copy, changeAt, { v: x1 });
  return {
    workbook: withComputedValues(copy),
    found,
    iterations,
    changingValue: found ? x1 : originalValue,
    resultValue: found ? f1 + input.toValue : originalResult,
    targetValue: input.toValue,
  };
}

export interface DataTableInput {
  /** Result formula cell, e.g. `Sheet1!B1`. */
  resultCell: string;
  /** Top-left destination of the table layout. */
  destination: string;
  rowInputCell?: string | undefined;
  columnInputCell?: string | undefined;
  rowValues?: number[] | undefined;
  columnValues?: number[] | undefined;
}

/**
 * Excel Data Table: one-variable (row or column input) or two-variable.
 * Body cells carry `=TABLE(rowInput,columnInput)` formulas with computed
 * values, so Automatic Except Data Tables applies to them.
 */
export function dataTable(
  workbook: SheetWorkbook,
  input: DataTableInput,
): { workbook: SheetWorkbook; cells: number } {
  const resultAt = parseSheetRef(workbook, input.resultCell);
  const dest = parseSheetRef(workbook, input.destination);
  const rowInput = input.rowInputCell ? parseSheetRef(workbook, input.rowInputCell) : null;
  const colInput = input.columnInputCell ? parseSheetRef(workbook, input.columnInputCell) : null;
  if (!rowInput && !colInput) throw new Error('Data Table needs a row and/or column input cell');
  const rowValues = rowInput ? (input.rowValues ?? []) : [];
  const columnValues = colInput ? (input.columnValues ?? []) : [];
  if (rowInput && rowValues.length === 0) throw new Error('Row input values are empty');
  if (colInput && columnValues.length === 0) throw new Error('Column input values are empty');
  const copy = structuredClone(workbook);
  const at = (row: number, col: number): ParsedRef => ({
    ...dest,
    row: dest.row + row,
    col: dest.col + col,
    ref: `${columnLetters(dest.col + col)}${dest.row + row + 1}`,
  });
  // Qualify refs that point off the destination sheet, quoting sheet
  // names the way parseSheetRef expects them back.
  const qualified = (atRef: ParsedRef) =>
    atRef.sheetId === dest.sheetId
      ? atRef.ref
      : `'${atRef.sheetName.replace(/'/g, "''")}'!${atRef.ref}`;
  writeCell(copy, at(0, 0), {
    f: `=${qualified(resultAt)}`,
    v: evaluateWith(workbook, [], resultAt),
  });
  rowValues.forEach((value, i) => {
    writeCell(copy, at(0, i + 1), { v: value });
  });
  columnValues.forEach((value, i) => {
    writeCell(copy, at(i + 1, 0), { v: value });
  });
  const tableFormula = `=TABLE(${rowInput ? qualified(rowInput) : ''},${colInput ? qualified(colInput) : ''})`;
  let cells = 0;
  const rows = colInput ? columnValues : [null];
  const cols = rowInput ? rowValues : [null];
  rows.forEach((columnValue, r) => {
    cols.forEach((rowValue, c) => {
      const overrides: { at: ParsedRef; value: number }[] = [];
      if (rowInput && rowValue !== null) overrides.push({ at: rowInput, value: rowValue });
      if (colInput && columnValue !== null) overrides.push({ at: colInput, value: columnValue });
      const value = evaluateWith(workbook, overrides, resultAt);
      // One-variable column table: results in the column right of inputs;
      // one-variable row table: results in the row below inputs.
      const target =
        rowInput && colInput ? at(r + 1, c + 1) : colInput ? at(r + 1, 1) : at(1, c + 1);
      writeCell(copy, target, { f: tableFormula, v: value });
      cells += 1;
    });
  });
  return { workbook: copy, cells };
}

/** Add or edit (upsert by id) a scenario; names are unique per sheet. */
export function upsertScenario(
  workbook: SheetWorkbook,
  scenario: SheetScenario,
): { workbook: SheetWorkbook; scenario: SheetScenario } {
  const copy = structuredClone(workbook);
  copy.scenarios ??= [];
  const clash = copy.scenarios.find(
    (s) =>
      s.id !== scenario.id &&
      s.sheetId === scenario.sheetId &&
      s.name.toLowerCase() === scenario.name.toLowerCase(),
  );
  if (clash) throw new Error(`Scenario name already exists: ${scenario.name}`);
  for (const cell of scenario.changingCells) {
    parseSheetRef(copy, cell.ref);
  }
  const index = copy.scenarios.findIndex((s) => s.id === scenario.id);
  if (index >= 0) copy.scenarios[index] = scenario;
  else copy.scenarios.push(scenario);
  return { workbook: copy, scenario };
}

export function deleteScenario(
  workbook: SheetWorkbook,
  id: string,
): { workbook: SheetWorkbook; deleted: boolean } {
  const copy = structuredClone(workbook);
  const before = (copy.scenarios ?? []).length;
  copy.scenarios = (copy.scenarios ?? []).filter((s) => s.id !== id);
  return { workbook: copy, deleted: copy.scenarios.length < before };
}

/** Show a scenario: apply its changing values and recalculate. */
export function showScenario(
  workbook: SheetWorkbook,
  id: string,
): { workbook: SheetWorkbook; scenario: SheetScenario } {
  const scenario = (workbook.scenarios ?? []).find((s) => s.id === id);
  if (!scenario) throw new Error(`Unknown scenario: ${id}`);
  const copy = structuredClone(workbook);
  for (const cell of scenario.changingCells) {
    const at = parseSheetRef(copy, cell.ref);
    writeCell(copy, { ...at, sheetId: scenario.sheetId }, { v: cell.value });
  }
  return { workbook: withComputedValues(copy), scenario };
}

/** Merge scenarios from another workbook; name collisions renamed. */
export function mergeScenarios(
  workbook: SheetWorkbook,
  other: SheetWorkbook,
): { workbook: SheetWorkbook; merged: number } {
  const copy = structuredClone(workbook);
  copy.scenarios ??= [];
  let merged = 0;
  for (const incoming of other.scenarios ?? []) {
    let name = incoming.name;
    let suffix = 2;
    while (
      copy.scenarios.some(
        (s) => s.sheetId === incoming.sheetId && s.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      name = `${incoming.name} (${suffix})`;
      suffix += 1;
    }
    copy.scenarios.push({
      ...structuredClone(incoming),
      id: `scenario-${Date.now().toString(36)}-${merged}`,
      name,
    });
    merged += 1;
  }
  return { workbook: copy, merged };
}

/** Scenario summary report on a new sheet (changing + result cells). */
export function scenarioSummary(
  workbook: SheetWorkbook,
  resultCells: string[],
): { workbook: SheetWorkbook; sheetName: string } {
  const scenarios = workbook.scenarios ?? [];
  if (scenarios.length === 0) throw new Error('No scenarios to summarise');
  const copy = structuredClone(workbook);
  const sheetId = `sheet-${Date.now().toString(36)}`;
  let sheetName = 'Scenario Summary';
  let suffix = 2;
  while (copy.sheetOrder.some((id) => copy.sheets[id]?.name === sheetName)) {
    sheetName = `Scenario Summary ${suffix}`;
    suffix += 1;
  }
  const changingRefs = [...new Set(scenarios.flatMap((s) => s.changingCells.map((c) => c.ref)))];
  const results = resultCells.length
    ? resultCells
    : [...new Set(scenarios.flatMap((s) => s.resultCells))];
  const cellData: Record<string, Record<string, { v: CellValue }>> = {};
  const put = (row: number, col: number, v: CellValue) => {
    cellData[String(row)] ??= {};
    const rowData = cellData[String(row)] as Record<string, { v: CellValue }>;
    rowData[String(col)] = { v };
  };
  put(0, 0, 'Scenario Summary');
  put(1, 0, '');
  put(1, 1, 'Current Values');
  scenarios.forEach((s, i) => {
    put(1, i + 2, s.name);
  });
  let row = 2;
  put(row, 0, 'Changing Cells');
  row += 1;
  for (const ref of changingRefs) {
    put(row, 0, ref);
    const at = parseSheetRef(workbook, ref);
    put(row, 1, cellAt(workbook, at)?.v ?? null);
    scenarios.forEach((s, i) => {
      put(row, i + 2, s.changingCells.find((c) => c.ref === ref)?.value ?? null);
    });
    row += 1;
  }
  put(row, 0, 'Result Cells');
  row += 1;
  for (const ref of results) {
    put(row, 0, ref);
    const at = parseSheetRef(workbook, ref);
    put(row, 1, new SheetCalculator(workbook).cellValue(at.sheetId, at.row, at.col));
    scenarios.forEach((s, i) => {
      const shown = showScenario(workbook, s.id).workbook;
      put(row, i + 2, new SheetCalculator(shown).cellValue(at.sheetId, at.row, at.col));
    });
    row += 1;
  }
  copy.sheets[sheetId] = {
    ...structuredClone(
      copy.sheets[copy.sheetOrder[0] as string] as SheetWorkbook['sheets'][string],
    ),
    id: sheetId,
    name: sheetName,
    cellData,
    mergeData: [],
    tables: [],
    hyperlinks: [],
    conditionalFormats: [],
    charts: [],
    dataValidations: [],
  };
  copy.sheetOrder.push(sheetId);
  return { workbook: copy, sheetName };
}

export type ConsolidateFunction =
  'sum' | 'average' | 'count' | 'max' | 'min' | 'product' | 'stdDev' | 'var';

const CONSOLIDATE_FORMULA: Record<ConsolidateFunction, string> = {
  sum: 'SUM',
  average: 'AVERAGE',
  count: 'COUNT',
  max: 'MAX',
  min: 'MIN',
  product: 'PRODUCT',
  stdDev: 'STDEV',
  var: 'VAR',
};

function aggregate(fn: ConsolidateFunction, values: number[]): number | null {
  if (values.length === 0) return null;
  switch (fn) {
    case 'sum':
      return values.reduce((a, b) => a + b, 0);
    case 'average':
      return values.reduce((a, b) => a + b, 0) / values.length;
    case 'count':
      return values.length;
    case 'max':
      return Math.max(...values);
    case 'min':
      return Math.min(...values);
    case 'product':
      return values.reduce((a, b) => a * b, 1);
    case 'stdDev':
    case 'var': {
      if (values.length < 2) return null;
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1);
      return fn === 'var' ? variance : Math.sqrt(variance);
    }
  }
}

function parseRange(workbook: SheetWorkbook, input: string) {
  const [startText, endText] = input.split(':');
  if (!startText || !endText) throw new Error(`Invalid range: ${input}`);
  const start = parseSheetRef(workbook, startText);
  const end = parseSheetRef(
    workbook,
    endText.includes('!') ? endText : `'${start.sheetName.replace(/'/g, "''")}'!${endText}`,
  );
  if (end.sheetId !== start.sheetId) {
    throw new Error(`Range spans multiple sheets (3D ranges unsupported): ${input}`);
  }
  return {
    sheetId: start.sheetId,
    sheetName: start.sheetName,
    startRow: Math.min(start.row, end.row),
    endRow: Math.max(start.row, end.row),
    startCol: Math.min(start.col, end.col),
    endCol: Math.max(start.col, end.col),
  };
}

/** Excel Consolidate: aggregate source ranges by position or labels. */
export function consolidate(
  workbook: SheetWorkbook,
  input: {
    function: ConsolidateFunction;
    references: string[];
    destination: string;
    topRow?: boolean | undefined;
    leftColumn?: boolean | undefined;
    createLinks?: boolean | undefined;
  },
): { workbook: SheetWorkbook; rows: number; columns: number } {
  if (input.references.length === 0) throw new Error('Consolidate needs at least one reference');
  const dest = parseSheetRef(workbook, input.destination);
  const ranges = input.references.map((ref) => parseRange(workbook, ref));
  const calc = new SheetCalculator(workbook);
  const valueAt = (sheetId: string, row: number, col: number): CellValue => {
    try {
      return calc.cellValue(sheetId, row, col);
    } catch (error) {
      ignoreCaughtError(
        'value at in sheet what if',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      return null;
    }
  };
  // Key each source cell by (rowLabel, colLabel) or position.
  const buckets = new Map<string, { values: number[]; refs: string[] }>();
  const rowKeys: string[] = [];
  const colKeys: string[] = [];
  for (const range of ranges) {
    for (let r = range.startRow; r <= range.endRow; r += 1) {
      for (let c = range.startCol; c <= range.endCol; c += 1) {
        if (input.topRow && r === range.startRow) continue;
        if (input.leftColumn && c === range.startCol) continue;
        const rowKey = input.leftColumn
          ? String(valueAt(range.sheetId, r, range.startCol) ?? '')
          : String(r - range.startRow);
        const colKey = input.topRow
          ? String(valueAt(range.sheetId, range.startRow, c) ?? '')
          : String(c - range.startCol);
        if (!rowKeys.includes(rowKey)) rowKeys.push(rowKey);
        if (!colKeys.includes(colKey)) colKeys.push(colKey);
        const key = `${rowKey}\u0000${colKey}`;
        const bucket = buckets.get(key) ?? { values: [], refs: [] };
        const value = valueAt(range.sheetId, r, c);
        if (typeof value === 'number') bucket.values.push(value);
        bucket.refs.push(`'${range.sheetName.replace(/'/g, "''")}'!${columnLetters(c)}${r + 1}`);
        buckets.set(key, bucket);
      }
    }
  }
  const copy = structuredClone(workbook);
  const labelOffset = input.leftColumn ? 1 : 0;
  const headerOffset = input.topRow ? 1 : 0;
  if (input.topRow) {
    colKeys.forEach((key, i) => {
      writeCell(copy, { ...dest, col: dest.col + labelOffset + i }, { v: key });
    });
  }
  rowKeys.forEach((rowKey, r) => {
    if (input.leftColumn) {
      writeCell(copy, { ...dest, row: dest.row + headerOffset + r }, { v: rowKey });
    }
    colKeys.forEach((colKey, c) => {
      const bucket = buckets.get(`${rowKey}\u0000${colKey}`);
      const target: ParsedRef = {
        ...dest,
        row: dest.row + headerOffset + r,
        col: dest.col + labelOffset + c,
        ref: '',
      };
      const value = bucket ? aggregate(input.function, bucket.values) : null;
      if (input.createLinks && bucket && bucket.refs.length > 0) {
        writeCell(copy, target, {
          f: `=${CONSOLIDATE_FORMULA[input.function]}(${bucket.refs.join(',')})`,
          v: value,
        });
      } else {
        writeCell(copy, target, { v: value });
      }
    });
  });
  return { workbook: copy, rows: rowKeys.length, columns: colKeys.length };
}

export interface FlashFillResult {
  values: (string | null)[];
  pattern: string;
  matched: number;
  unmatched: number[];
}

/**
 * Flash Fill: infer the transform from examples (substring between fixed
 * delimiters, prefix/suffix, case change, constant concatenation) and
 * apply it to the remaining source values. Unmatched rows are reported,
 * never guessed.
 */
export function flashFill(input: {
  examples: { source: string; filled: string }[];
  sources: string[];
}): FlashFillResult {
  const { examples, sources } = input;
  if (examples.length === 0) throw new Error('Flash Fill needs at least one example');
  type Transform = { name: string; apply: (source: string) => string | null };
  const candidates: Transform[] = [];
  const first = examples[0] as { source: string; filled: string };
  // Case transforms.
  candidates.push(
    { name: 'uppercase', apply: (s) => s.toUpperCase() },
    { name: 'lowercase', apply: (s) => s.toLowerCase() },
    {
      name: 'capitalize',
      apply: (s) => s.replace(/\b\w/g, (ch) => ch.toUpperCase()),
    },
  );
  // Substring: filled occurs inside source at a delimiter-bounded span.
  const at = first.source.indexOf(first.filled);
  if (at >= 0 && first.filled.length > 0) {
    const before = first.source.slice(0, at);
    const after = first.source.slice(at + first.filled.length);
    const lastDelim = (text: string) => text.match(/[^A-Za-z0-9]*$/)?.[0] ?? '';
    const firstDelim = (text: string) => text.match(/^[^A-Za-z0-9]*/)?.[0] ?? '';
    const prefixDelim = lastDelim(before);
    const suffixDelim = firstDelim(after);
    candidates.push({
      name: 'extract between delimiters',
      apply: (s) => {
        let start = 0;
        if (prefixDelim) {
          const i = s.indexOf(prefixDelim);
          if (i < 0) return null;
          start = i + prefixDelim.length;
        }
        let end = s.length;
        if (suffixDelim) {
          const i = s.indexOf(suffixDelim, start);
          if (i < 0) return null;
          end = i;
        }
        const out = s.slice(start, end);
        return out.length > 0 ? out : null;
      },
    });
    // Word position: nth whitespace-separated token.
    const tokens = first.source.split(/\s+/);
    const tokenIndex = tokens.indexOf(first.filled);
    if (tokenIndex >= 0) {
      candidates.push({
        name: `word ${tokenIndex + 1}`,
        apply: (s) => s.split(/\s+/)[tokenIndex] ?? null,
      });
    }
  }
  // Constant prefix/suffix around the whole source.
  if (first.filled.endsWith(first.source) && first.filled.length > first.source.length) {
    const prefix = first.filled.slice(0, first.filled.length - first.source.length);
    candidates.push({ name: 'add prefix', apply: (s) => `${prefix}${s}` });
  }
  if (first.filled.startsWith(first.source) && first.filled.length > first.source.length) {
    const suffix = first.filled.slice(first.source.length);
    candidates.push({ name: 'add suffix', apply: (s) => `${s}${suffix}` });
  }
  const chosen = candidates.find((candidate) =>
    examples.every((example) => candidate.apply(example.source) === example.filled),
  );
  if (!chosen) {
    return {
      values: sources.map(() => null),
      pattern: 'no pattern recognised',
      matched: 0,
      unmatched: sources.map((_, i) => i),
    };
  }
  const values = sources.map((source) => chosen.apply(source));
  const unmatched = values.flatMap((value, i) => (value === null ? [i] : []));
  return {
    values,
    pattern: chosen.name,
    matched: values.length - unmatched.length,
    unmatched,
  };
}
