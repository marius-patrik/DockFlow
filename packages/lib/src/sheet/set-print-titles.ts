import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetPageSetup, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-page-setup-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-page-setup-pick-sheet';

function parseTitleRows(text: string): { start: number; end: number } {
  const match = /^\$?(\d+)(?::\$?(\d+))?$/.exec(text.trim());
  if (!match) throw new Error(`Invalid repeat rows: ${text}`);
  const a = Number(match[1]) - 1;
  const b = Number(match[2] ?? match[1]) - 1;
  if (a < 0 || b < 0) throw new Error(`Invalid repeat rows: ${text}`);
  return { start: Math.min(a, b), end: Math.max(a, b) };
}

function parseTitleColumns(text: string): { start: number; end: number } {
  const match = /^\$?([A-Za-z]{1,3})(?::\$?([A-Za-z]{1,3}))?$/.exec(text.trim());
  if (!match) throw new Error(`Invalid repeat columns: ${text}`);
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid repeat columns: ${text}`);
  return { start: range.startColumn, end: range.endColumn };
}

/**
 * Set/clear print titles. `rows: '1:2'`, `columns: 'A:B'`; null
 * clears that axis, undefined leaves it unchanged.
 */
export function setPrintTitles(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    rows?: string | null | undefined;
    columns?: string | null | undefined;
  },
): { workbook: SheetWorkbook; printTitles: SheetPageSetup['printTitles'] } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const titles = { ...sheet.pageSetup.printTitles };
  if (options.rows !== undefined)
    titles.rows = options.rows === null ? undefined : parseTitleRows(options.rows);
  if (options.columns !== undefined)
    titles.columns = options.columns === null ? undefined : parseTitleColumns(options.columns);
  sheet.pageSetup.printTitles = titles;
  return { workbook: next, printTitles: structuredClone(titles) };
}
