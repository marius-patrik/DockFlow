import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseAuditRef } from './parse-audit-ref';
import { refOf } from './sheet-audit-ref-of';
import { watchRows } from './watch-rows';

export function removeWatch(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string },
) {
  const start = parseAuditRef(wb, input);
  const ref = refOf(start.row, start.col);
  const workbook = {
    ...wb,
    watches: (wb.watches ?? []).filter((w) => !(w.sheetId === start.sheetId && w.ref === ref)),
  };
  return { workbook, watches: watchRows(workbook) };
}
