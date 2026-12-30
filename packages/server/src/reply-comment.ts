import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { commentOrThrow } from './sheet-review-comment-or-throw';
import { message } from './sheet-review-message';

export function replyComment(
  workbook: SheetWorkbook,
  input: { id: string; author: string; text: string },
) {
  const comment = commentOrThrow(workbook, input.id);
  comment.messages.push(message(input.author, input.text));
  comment.resolved = false;
  return { workbook, comment };
}
