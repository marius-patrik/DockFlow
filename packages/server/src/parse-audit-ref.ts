import { columnIndex, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetByName } from './sheet-audit-sheet-by-name';
import { FormulaError } from './sheet-formula-parser';

export function parseAuditRef(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string },
): { sheetId: string; row: number; col: number } {
  const m = /^(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_.]*))?!?\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(
    input.ref.trim(),
  );
  if (!m) throw new FormulaError('#REF!');
  const sheetId = sheetByName(wb, input.sheetName ?? m[1]?.replace(/''/g, "'") ?? m[2]);
  return { sheetId, col: columnIndex(m[3] ?? ''), row: Number(m[4]) - 1 };
}
