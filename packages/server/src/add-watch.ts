import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseAuditRef } from './parse-audit-ref';
import { refOf } from './sheet-audit-ref-of';
import { watchRows } from './watch-rows';

export function addWatch(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string },
) {
  const start = parseAuditRef(wb, input);
  const watch = { sheetId: start.sheetId, ref: refOf(start.row, start.col) };
  const watches = [...(wb.watches ?? [])];
  if (!watches.some((w) => w.sheetId === watch.sheetId && w.ref === watch.ref)) watches.push(watch);
  const workbook = { ...wb, watches: watches.slice(0, 256) };
  return { workbook, watches: watchRows(workbook) };
}
