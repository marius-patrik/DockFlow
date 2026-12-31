import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseAuditRef } from './parse-audit-ref';
import { auditCell } from './sheet-audit-audit-cell';
import { SheetCalculator } from './sheet-calc';

export function watchRows(wb: SheetWorkbook) {
  const calc = new SheetCalculator(wb);
  return (wb.watches ?? []).map((watch) => {
    const sheet = wb.sheets[watch.sheetId];
    let row = 0;
    let col = 0;
    try {
      ({ row, col } = parseAuditRef(wb, { sheetName: sheet?.name, ref: watch.ref }));
    } catch {
      return {
        sheet: sheet?.name ?? watch.sheetId,
        ref: watch.ref,
        formula: null,
        value: null,
        error: '#REF!',
      };
    }
    const cell = auditCell(wb, calc, watch.sheetId, row, col, 0);
    return {
      sheet: cell.sheet,
      ref: cell.ref,
      formula: cell.formula ?? null,
      value: cell.value,
      ...(cell.error ? { error: cell.error } : {}),
    };
  });
}
