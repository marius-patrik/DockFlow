import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { directPrecedents } from './direct-precedents';
import { parseAuditRef } from './parse-audit-ref';
import type { AuditCell } from './sheet-audit';
import { auditCell } from './sheet-audit-audit-cell';
import { key } from './sheet-audit-key';
import { SheetCalculator } from './sheet-calc';

export function traceDependents(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string; levels?: number | undefined },
) {
  const start = parseAuditRef(wb, input);
  const maxLevel = Math.min(Math.max(input.levels ?? 3, 1), 10);
  const calc = new SheetCalculator(wb);
  // Reverse graph over every formula cell.
  const reverse = new Map<string, { sheetId: string; row: number; col: number }[]>();
  for (const sheetId of wb.sheetOrder) {
    const sheet = wb.sheets[sheetId];
    if (!sheet) continue;
    for (const [rowKey, cols] of Object.entries(sheet.cellData))
      for (const [colKey, cell] of Object.entries(cols)) {
        if (!cell.f) continue;
        let direct: ReturnType<typeof directPrecedents>;
        try {
          direct = directPrecedents(wb, sheetId, Number(rowKey), cell.f);
        } catch {
          continue;
        }
        for (const p of direct.cells) {
          const k = key(p.sheetId, p.row, p.col);
          reverse.set(k, [
            ...(reverse.get(k) ?? []),
            { sheetId, row: Number(rowKey), col: Number(colKey) },
          ]);
        }
      }
  }
  const out: AuditCell[] = [];
  const seen = new Set([key(start.sheetId, start.row, start.col)]);
  let frontier = [start];
  for (let level = 1; level <= maxLevel && frontier.length; level++) {
    const next: typeof frontier = [];
    for (const cell of frontier)
      for (const dep of reverse.get(key(cell.sheetId, cell.row, cell.col)) ?? []) {
        const k = key(dep.sheetId, dep.row, dep.col);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(auditCell(wb, calc, dep.sheetId, dep.row, dep.col, level));
        next.push(dep);
      }
    frontier = next;
  }
  return { target: auditCell(wb, calc, start.sheetId, start.row, start.col, 0), dependents: out };
}
