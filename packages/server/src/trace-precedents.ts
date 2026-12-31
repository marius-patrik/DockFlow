import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { directPrecedents } from './direct-precedents';
import { parseAuditRef } from './parse-audit-ref';
import type { AuditCell } from './sheet-audit';
import { auditCell } from './sheet-audit-audit-cell';
import { key } from './sheet-audit-key';
import { SheetCalculator } from './sheet-calc';

export function tracePrecedents(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string; levels?: number | undefined },
) {
  const start = parseAuditRef(wb, input);
  const maxLevel = Math.min(Math.max(input.levels ?? 3, 1), 10);
  const calc = new SheetCalculator(wb);
  const out: AuditCell[] = [];
  const seen = new Set([key(start.sheetId, start.row, start.col)]);
  let frontier = [start];
  let truncated = false;
  for (let level = 1; level <= maxLevel && frontier.length; level++) {
    const next: typeof frontier = [];
    for (const cell of frontier) {
      const formula = wb.sheets[cell.sheetId]?.cellData[String(cell.row)]?.[String(cell.col)]?.f;
      if (!formula) continue;
      let direct: ReturnType<typeof directPrecedents>;
      try {
        direct = directPrecedents(wb, cell.sheetId, cell.row, formula);
      } catch {
        continue;
      }
      truncated ||= direct.truncated;
      for (const p of direct.cells) {
        const k = key(p.sheetId, p.row, p.col);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(auditCell(wb, calc, p.sheetId, p.row, p.col, level));
        next.push(p);
      }
    }
    frontier = next;
  }
  return {
    target: auditCell(wb, calc, start.sheetId, start.row, start.col, 0),
    precedents: out,
    truncated,
  };
}
