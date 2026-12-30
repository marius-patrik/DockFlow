import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { MAX_RECENT_SYMBOLS } from '@dockflow/plugin-sheet/functions/sheet-symbols';
import { parseA1Range } from './parse-a1-range';

/**
 * Insert a symbol into a cell (append to existing text by default,
 * Excel inserts at the cursor; the sidebar appends), and record it
 * as most-recently-used on the workbook.
 */
export function insertSymbol(
  workbook: SheetWorkbook,
  input: {
    sheetName?: string | undefined;
    cell: string;
    symbol: string;
    mode?: 'append' | 'replace' | undefined;
  },
): { workbook: SheetWorkbook; value: string; recentSymbols: string[] } {
  const symbol = input.symbol;
  if (!symbol || [...symbol].length > 4) throw new Error(`Invalid symbol: ${symbol}`);
  const range = parseA1Range(input.cell);
  if (!range || range.startRow !== range.endRow || range.startColumn !== range.endColumn) {
    throw new Error(`Invalid cell: ${input.cell}`);
  }
  const next = structuredClone(workbook);
  const sheet =
    (input.sheetName &&
      Object.values(next.sheets).find(
        (s) => s.name.toLowerCase() === input.sheetName?.toLowerCase(),
      )) ||
    next.sheets[next.sheetOrder[0] as string];
  if (!sheet) throw new Error('Workbook has no sheets');
  sheet.cellData[String(range.startRow)] ??= {};
  const row = sheet.cellData[String(range.startRow)] as Record<
    string,
    { v?: string | number | boolean | null; t?: number; f?: string }
  >;
  const cell = row[String(range.startColumn)] ?? {};
  if (cell.f) throw new Error('Cannot insert a symbol into a formula cell');
  const existing = typeof cell.v === 'string' ? cell.v : cell.v == null ? '' : String(cell.v);
  const value = input.mode === 'replace' ? symbol : existing + symbol;
  row[String(range.startColumn)] = { ...cell, v: value, t: 1 };
  next.recentSymbols = [symbol, ...(next.recentSymbols ?? []).filter((s) => s !== symbol)].slice(
    0,
    MAX_RECENT_SYMBOLS,
  );
  return { workbook: next, value, recentSymbols: next.recentSymbols };
}
