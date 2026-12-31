import { deleteRows } from '@dockflow/lib/sheet/delete-rows';
import { outlineInfo } from '@dockflow/lib/sheet/outline-info';
import type { SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-outline-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-outline-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-outline-require-range';

function isSubtotalRow(sheet: SheetWorksheet, row: number): boolean {
  const cols = sheet.cellData[String(row)];
  if (!cols) return false;
  let hasSubtotal = false;
  let hasTotalLabel = false;
  for (const cell of Object.values(cols)) {
    if (cell.f && /^=\s*SUBTOTAL\s*\(/i.test(cell.f)) hasSubtotal = true;
    if (typeof cell.v === 'string' && /\bTotal$/.test(cell.v.trim())) hasTotalLabel = true;
  }
  return hasSubtotal && hasTotalLabel;
}

export function removeSubtotals(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range?: string | undefined } = {},
) {
  let next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const bounds = options.range ? requireRange(options.range) : null;
  const rows: number[] = [];
  for (const rowKey of Object.keys(sheet.cellData)) {
    const row = Number(rowKey);
    if (bounds && (row < bounds.startRow || row > bounds.endRow)) continue;
    if (isSubtotalRow(sheet, row)) rows.push(row);
  }
  rows.sort((a, b) => b - a);
  for (const row of rows) {
    next = deleteRows(next, {
      sheetName: sheet.name,
      range: `A${row + 1}:A${row + 1}`,
    }).workbook;
  }
  const after = pickSheet(next, options.sheetName);
  // Subtotal outline goes with the rows; breaks inside the block too.
  after.outline.rowLevels = {};
  after.outline.collapsedRows = [];
  if (bounds) {
    after.outline.rowBreaks = after.outline.rowBreaks.filter(
      (b) => b < bounds.startRow || b > bounds.endRow,
    );
  } else {
    after.outline.rowBreaks = [];
  }
  for (const entry of Object.values(after.rowData)) delete entry.hd;
  return { workbook: next, removed: rows.length, info: outlineInfo(next, options) };
}
