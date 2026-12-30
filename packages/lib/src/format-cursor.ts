import type { CursorState } from './editor-status';

export function formatCursor(cursor: CursorState): string {
  const base = `Ln ${cursor.line}, Col ${cursor.column}`;
  return cursor.selected > 0 ? `${base} (${cursor.selected} selected)` : base;
}
