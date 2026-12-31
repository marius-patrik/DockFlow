import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseMentions } from './parse-mentions';
import { commentOrThrow } from './sheet-review-comment-or-throw';

export function editCommentMessage(
  workbook: SheetWorkbook,
  input: { id: string; messageId: string; text: string },
) {
  const comment = commentOrThrow(workbook, input.id);
  const target = comment.messages.find((m) => m.id === input.messageId);
  if (!target) throw new Error(`Unknown message ${input.messageId}`);
  target.text = input.text;
  target.mentions = parseMentions(input.text);
  return { workbook, comment };
}
