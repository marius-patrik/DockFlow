import { REF_RE, type SheetGoToTarget } from '@dockflow/plugin-sheet/functions/sheet-find-replace';
import { columnIndex } from '@dockflow/plugin-sheet/functions/sheet-model';

export function parseRef(text: string): SheetGoToTarget['range'] | null {
  const m = REF_RE.exec(text.trim());
  if (!m) return null;
  const startColumn = columnIndex(m[1] ?? '');
  const startRow = Number(m[2]) - 1;
  const endColumn = m[3] ? columnIndex(m[3]) : startColumn;
  const endRow = m[4] ? Number(m[4]) - 1 : startRow;
  if (startRow < 0 || endRow < 0) return null;
  return {
    startRow: Math.min(startRow, endRow),
    startColumn: Math.min(startColumn, endColumn),
    endRow: Math.max(startRow, endRow),
    endColumn: Math.max(startColumn, endColumn),
  };
}
