import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { commentOrThrow } from './sheet-review-comment-or-throw';

export function deleteComment(workbook: SheetWorkbook, input: { id: string }) {
  commentOrThrow(workbook, input.id);
  workbook.comments = workbook.comments.filter((c) => c.id !== input.id);
  return { workbook };
}
