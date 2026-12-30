import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { commentOrThrow } from './sheet-review-comment-or-throw';

export function setCommentResolved(
  workbook: SheetWorkbook,
  input: { id: string; resolved: boolean },
) {
  const comment = commentOrThrow(workbook, input.id);
  comment.resolved = input.resolved;
  return { workbook, comment };
}
