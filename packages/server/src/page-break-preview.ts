import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { refOf } from './sheet-view-ref-of';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';

/** Page Break Preview: pages from print area/used range + manual breaks. */
export function pageBreakPreview(
  workbook: SheetWorkbook,
  input: { sheetId?: string | undefined } = {},
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  const sheet = sheetOrThrow(workbook, sheetId);
  let bounds = sheet.pageSetup.printArea[0];
  if (!bounds) {
    let endRow = 0;
    let endColumn = 0;
    for (const [row, cells] of Object.entries(sheet.cellData)) {
      endRow = Math.max(endRow, Number(row));
      for (const col of Object.keys(cells)) endColumn = Math.max(endColumn, Number(col));
    }
    bounds = { startRow: 0, startColumn: 0, endRow, endColumn };
  }
  const cuts = (start: number, end: number, breaks: number[]) =>
    [...new Set([start, ...breaks.filter((b) => b > start && b <= end), end + 1])].sort(
      (a, b) => a - b,
    );
  const rowCuts = cuts(bounds.startRow, bounds.endRow, sheet.outline.rowBreaks);
  const colCuts = cuts(bounds.startColumn, bounds.endColumn, sheet.pageSetup.columnBreaks);
  const bands = (cuts: number[]) =>
    cuts.slice(0, -1).map((start, i) => ({ start, end: (cuts[i + 1] ?? 0) - 1 }));
  const rowBands = bands(rowCuts);
  const colBands = bands(colCuts);
  const pages: {
    page: number;
    startRow: number;
    endRow: number;
    startColumn: number;
    endColumn: number;
    range: string;
  }[] = [];
  const push = (r: (typeof rowBands)[number], c: (typeof colBands)[number]) =>
    pages.push({
      page: pages.length + 1,
      startRow: r.start,
      endRow: r.end,
      startColumn: c.start,
      endColumn: c.end,
      range: `${refOf(r.start, c.start)}:${refOf(r.end, c.end)}`,
    });
  if (sheet.pageSetup.pageOrder === 'overThenDown')
    for (const c of colBands) for (const r of rowBands) push(r, c);
  else for (const r of rowBands) for (const c of colBands) push(r, c);
  return {
    sheetId,
    printArea: `${refOf(bounds.startRow, bounds.startColumn)}:${refOf(bounds.endRow, bounds.endColumn)}`,
    pageOrder: sheet.pageSetup.pageOrder,
    pages,
  };
}
