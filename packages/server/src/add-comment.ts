import type { SheetComment, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { message } from './sheet-review-message';
import { now } from './sheet-review-now';
import { sheetOrThrow } from './sheet-review-sheet-or-throw';
import { uid } from './sheet-review-uid';

export function addComment(
  workbook: SheetWorkbook,
  input: { sheetId: string; ref: string; author: string; text: string },
): { workbook: SheetWorkbook; comment: SheetComment } {
  sheetOrThrow(workbook, input.sheetId);
  const comment: SheetComment = {
    id: uid('comment'),
    sheetId: input.sheetId,
    ref: input.ref.trim().toUpperCase(),
    resolved: false,
    createdAt: now(),
    messages: [message(input.author, input.text)],
  };
  workbook.comments.push(comment);
  return { workbook, comment };
}
