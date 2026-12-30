import type { SheetComment, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function commentOrThrow(workbook: SheetWorkbook, id: string): SheetComment {
  const comment = workbook.comments.find((c) => c.id === id);
  if (!comment) throw new Error(`Unknown comment ${id}`);
  return comment;
}
