import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { calculationSettings } from './calculation-settings';
import { dependencyOrder } from './dependency-order';
import { type CellValue, SheetCalculator } from './sheet-calc';
import { type CalculateOptions, type CalculationStats, type FormulaCellRef } from './sheet-calculation';
import { keyOf } from './sheet-calculation-key-of';
import { FormulaError } from './sheet-formula-parser';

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
