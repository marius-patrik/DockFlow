import { omitUndefined, type PartialUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  columnLetters,
  defaultCalculation,
  type SheetCalculation,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { directPrecedents } from './sheet-audit';
import { type CellValue, SheetCalculator } from './sheet-calc';
import { FormulaError } from './sheet-formula-parser';

/**
 * Formulas > Calculation (slice 19, .agents/notes/requirements/sheet-calculation.md):
 * calculation options, Calculate Now / Sheet / full recalc, iterative
 * circular calculation, volatile + dirty tracking, dependency order
 * and external-link update policy. All processing server-side.
 */
export const VOLATILE_FUNCTIONS = [
  'NOW',
  'TODAY',
  'RAND',
  'RANDBETWEEN',
  'OFFSET',
  'INDIRECT',
  'CELL',
  'INFO',
] as const;

export function isVolatileFormula(formula: string): boolean {
  const src = formula.replace(/"[^"]*"/g, '""');
  return VOLATILE_FUNCTIONS.some((name) =>
    new RegExp(`(^|[^A-Za-z0-9_.])${name}\\s*\\(`, 'i').test(src),
  );
}

/** Data-table array formula `{=TABLE(A1)}` / `=TABLE(,B2)`. */
export function isDataTableFormula(formula: string): boolean {
  return /^\{?\s*=?\s*TABLE\s*\(/i.test(formula.trim());
}

/** External workbook reference: `[Book.xlsx]Sheet1!A1`, `'C:\[Book]Sheet'!A1`. */
export function externalReferences(formula: string): string[] {
  const src = formula.replace(/"[^"]*"/g, '""');
  return [...src.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1] as string);
}

export interface FormulaCellRef {
  sheetId: string;
  sheet: string;
  row: number;
  col: number;
  ref: string;
  formula: string;
  stored: CellValue;
  volatile: boolean;
  dataTable: boolean;
}
const keyOf = (sheetId: string, row: number, col: number) => `${sheetId}:${row}:${col}`;

export function formulaCells(wb: SheetWorkbook, sheetId?: string): FormulaCellRef[] {
  const out: FormulaCellRef[] = [];
  for (const id of wb.sheetOrder) {
    if (sheetId && id !== sheetId) continue;
    const sheet = wb.sheets[id];
    if (!sheet) continue;
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, cell] of Object.entries(cols)) {
        if (!cell.f) continue;
        const row = Number(rowKey);
        const col = Number(colKey);
        out.push({
          sheetId: id,
          sheet: sheet.name,
          row,
          col,
          ref: `${columnLetters(col)}${row + 1}`,
          formula: cell.f,
          stored: cell.v ?? null,
          volatile: isVolatileFormula(cell.f),
          dataTable: isDataTableFormula(cell.f),
        });
      }
    }
  }
  return out;
}

/**
 * Topological dependency order over formula cells (precedents first),
 * grouped into levels — the unit a parallel calculator consumes.
 * Cells in cycles land in `circular` in sheet order.
 */
export function dependencyOrder(wb: SheetWorkbook): {
  order: FormulaCellRef[];
  levels: string[][];
  circular: FormulaCellRef[];
} {
  const cells = formulaCells(wb);
  const byKey = new Map(cells.map((c) => [keyOf(c.sheetId, c.row, c.col), c]));
  const deps = new Map<string, Set<string>>();
  for (const cell of cells) {
    const set = new Set<string>();
    try {
      for (const p of directPrecedents(wb, cell.sheetId, cell.row, cell.formula).cells) {
        const k = keyOf(p.sheetId, p.row, p.col);
        if (byKey.has(k)) set.add(k);
      }
    } catch {
      // Unparseable formulas order as leaves; evaluation reports the error.
    }
    deps.set(keyOf(cell.sheetId, cell.row, cell.col), set);
  }
  const done = new Set<string>();
  const order: FormulaCellRef[] = [];
  const levels: string[][] = [];
  let remaining = cells.filter((c) => !done.has(keyOf(c.sheetId, c.row, c.col)));
  while (remaining.length) {
    const ready = remaining.filter((c) =>
      [...(deps.get(keyOf(c.sheetId, c.row, c.col)) ?? [])].every((d) => done.has(d)),
    );
    if (!ready.length) break;
    levels.push(ready.map((c) => `${c.sheet}!${c.ref}`));
    for (const cell of ready) {
      done.add(keyOf(cell.sheetId, cell.row, cell.col));
      order.push(cell);
    }
    remaining = cells.filter((c) => !done.has(keyOf(c.sheetId, c.row, c.col)));
  }
  return { order, levels, circular: remaining };
}

export function calculationSettings(wb: SheetWorkbook): SheetCalculation {
  return { ...defaultCalculation(), ...(wb.calculation ?? {}) };
}

export function setCalculationSettings(
  wb: SheetWorkbook,
  patch: PartialUndefined<SheetCalculation>,
): { workbook: SheetWorkbook; settings: SheetCalculation } {
  const settings = { ...calculationSettings(wb), ...omitUndefined(patch) };
  if (settings.maxIterations < 1 || settings.maxIterations > 32767)
    throw new FormulaError('#VALUE!');
  if (!(settings.maxChange > 0)) throw new FormulaError('#VALUE!');
  const workbook = structuredClone(wb);
  workbook.calculation = settings;
  return { workbook, settings };
}

export interface CalculationStatus {
  settings: SheetCalculation;
  formulaCells: number;
  /** Stored value differs from computed (or volatile): needs Calculate. */
  dirty: { sheet: string; ref: string; stored: CellValue; computed: CellValue }[];
  volatile: string[];
  dataTables: string[];
  circular: string[];
  externalLinks: string[];
  /** What opening the workbook does about external links. */
  externalLinkPrompt: 'update' | 'ask' | 'keepStored';
  dependencyLevels: number;
  needsCalculation: boolean;
}

export function calculationStatus(wb: SheetWorkbook): CalculationStatus {
  const settings = calculationSettings(wb);
  const cells = formulaCells(wb);
  const { levels, circular } = dependencyOrder(wb);
  const calc = new SheetCalculator(wb);
  const dirty: CalculationStatus['dirty'] = [];
  const links = new Set<string>();
  for (const cell of cells) {
    for (const link of externalReferences(cell.formula)) links.add(link);
    let computed: CellValue = null;
    try {
      computed = calc.cellValue(cell.sheetId, cell.row, cell.col);
    } catch (error) {
      ignoreCaughtError(
        'calculation status in sheet calculation',
        error,
        'formula error reads as an empty cell value',
      );
      computed = null;
    }
    if (cell.volatile || computed !== cell.stored)
      dirty.push({ sheet: cell.sheet, ref: cell.ref, stored: cell.stored, computed });
  }
  return {
    settings,
    formulaCells: cells.length,
    dirty,
    volatile: cells.filter((c) => c.volatile).map((c) => `${c.sheet}!${c.ref}`),
    dataTables: cells.filter((c) => c.dataTable).map((c) => `${c.sheet}!${c.ref}`),
    circular: circular.map((c) => `${c.sheet}!${c.ref}`),
    externalLinks: [...links],
    externalLinkPrompt:
      settings.externalLinkUpdate === 'auto'
        ? 'update'
        : settings.externalLinkUpdate === 'manual'
          ? 'ask'
          : 'keepStored',
    dependencyLevels: levels.length,
    needsCalculation: dirty.length > 0,
  };
}

export interface CalculationStats {
  scope: 'workbook' | 'sheet' | 'full';
  trigger: 'auto' | 'now';
  mode: SheetCalculation['mode'];
  formulaCells: number;
  calculated: number;
  changed: number;
  errors: { sheet: string; ref: string; error: string }[];
  volatile: number;
  skippedDataTables: number;
  circular: string[];
  iterations: number;
  converged: boolean;
  dependencyLevels: number;
  durationMs: number;
  cancelled: boolean;
}

export interface CalculateOptions {
  scope?: 'workbook' | 'sheet' | 'full' | undefined;
  sheetName?: string | undefined;
  /** auto = recalculation on edit (mode applies); now = Calculate Now. */
  trigger?: 'auto' | 'now' | undefined;
  signal?: AbortSignal | undefined;
  onProgress?: ((done: number, total: number) => void) | undefined;
}

/** One evaluation pass over active cells (progress + cancel aware). */
function runCalculationPass(
  workbook: SheetWorkbook,
  active: FormulaCellRef[],
  seed: Map<string, CellValue>,
  iterative: boolean,
  options: CalculateOptions,
  stats: CalculationStats,
): Map<string, CellValue> {
  const calc = new SheetCalculator(workbook, { seed, iterative });
  const next = new Map<string, CellValue>();
  stats.errors = [];
  let done = 0;
  for (const cell of active) {
    if (options.signal?.aborted) {
      stats.cancelled = true;
      break;
    }
    try {
      next.set(
        keyOf(cell.sheetId, cell.row, cell.col),
        calc.cellValue(cell.sheetId, cell.row, cell.col),
      );
    } catch (error) {
      next.set(keyOf(cell.sheetId, cell.row, cell.col), null);
      stats.errors.push({
        sheet: cell.sheet,
        ref: cell.ref,
        error: error instanceof FormulaError ? error.code : '#VALUE!',
      });
    }
    options.onProgress?.(++done, active.length);
  }
  return next;
}

/** Largest change among circular cells between two passes. */
function circularDelta(
  circular: FormulaCellRef[],
  seed: Map<string, CellValue>,
  next: Map<string, CellValue>,
): number {
  let maxDelta = 0;
  for (const cell of circular) {
    const k = keyOf(cell.sheetId, cell.row, cell.col);
    const before = seed.get(k);
    const after = next.get(k);
    if (typeof before === 'number' && typeof after === 'number')
      maxDelta = Math.max(maxDelta, Math.abs(after - before));
    else if (before !== after) maxDelta = Number.POSITIVE_INFINITY;
  }
  return maxDelta;
}

/** Write computed values into the workbook copy, counting changes. */
function writeCalculatedValues(
  workbook: SheetWorkbook,
  active: FormulaCellRef[],
  values: Map<string, CellValue>,
  stats: CalculationStats,
): void {
  for (const cell of active) {
    const k = keyOf(cell.sheetId, cell.row, cell.col);
    if (!values.has(k)) continue;
    const value = values.get(k) ?? null;
    const target = workbook.sheets[cell.sheetId]?.cellData[String(cell.row)]?.[String(cell.col)];
    if (!target) continue;
    if (target.v !== value) stats.changed++;
    target.v = value;
    stats.calculated++;
  }
}

/**
 * Calculate and write computed values into a copy of the workbook.
 * Manual mode + auto trigger is a no-op (stored values stay stale,
 * Excel behaviour); autoExceptDataTables + auto trigger skips
 * data-table cells. Iterative settings run circular formulas to a
 * fixed point within maxIterations / maxChange.
 */
export function calculateWorkbookNow(
  wb: SheetWorkbook,
  options: CalculateOptions = {},
): { workbook: SheetWorkbook; stats: CalculationStats } {
  const started = Date.now();
  const settings = calculationSettings(wb);
  const scope = options.scope ?? 'workbook';
  const trigger = options.trigger ?? 'now';
  const workbook = structuredClone(wb);
  workbook.calculation = settings;
  const sheetId = options.sheetName
    ? wb.sheetOrder.find(
        (id) => wb.sheets[id]?.name.toLowerCase() === options.sheetName?.toLowerCase(),
      )
    : undefined;
  if (options.sheetName && !sheetId) throw new FormulaError('#REF!');
  const { order, levels, circular } = dependencyOrder(wb);
  const inScope = (c: FormulaCellRef) => scope !== 'sheet' || c.sheetId === sheetId;
  const targets = [...order, ...circular].filter(inScope);
  const stats: CalculationStats = {
    scope,
    trigger,
    mode: settings.mode,
    formulaCells: targets.length,
    calculated: 0,
    changed: 0,
    errors: [],
    volatile: targets.filter((c) => c.volatile).length,
    skippedDataTables: 0,
    circular: circular.filter(inScope).map((c) => `${c.sheet}!${c.ref}`),
    iterations: 0,
    converged: true,
    dependencyLevels: levels.length,
    durationMs: 0,
    cancelled: false,
  };
  if (trigger === 'auto' && settings.mode === 'manual') {
    stats.durationMs = Date.now() - started;
    return { workbook, stats };
  }
  const skipTables = trigger === 'auto' && settings.mode === 'autoExceptDataTables';
  const active = targets.filter((c) => {
    if (skipTables && c.dataTable) {
      stats.skippedDataTables++;
      return false;
    }
    return true;
  });

  // Iterative passes seed circular cells from the previous pass
  // (stored values first, ignored on a forced full recalc).
  let seed = new Map<string, CellValue>();
  if (settings.iterate && scope !== 'full')
    for (const c of circular) seed.set(keyOf(c.sheetId, c.row, c.col), c.stored ?? 0);
  const maxPasses = settings.iterate && circular.length ? settings.maxIterations : 1;
  let values = new Map<string, CellValue>();
  for (let pass = 1; pass <= maxPasses; pass++) {
    stats.iterations = pass;
    const next = runCalculationPass(workbook, active, seed, settings.iterate, options, stats);
    values = next;
    if (stats.cancelled || maxPasses === 1) break;
    const maxDelta = circularDelta(circular, seed, next);
    seed = new Map([...seed, ...next]);
    if (maxDelta < settings.maxChange) {
      stats.converged = true;
      break;
    }
    if (pass === maxPasses) stats.converged = false;
  }

  writeCalculatedValues(workbook, active, values, stats);
  stats.durationMs = Date.now() - started;
  return { workbook, stats };
}
