import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { addComment } from './add-comment';
import { sheetOrThrow } from './sheet-review-sheet-or-throw';

/** Convert one note (or all when id omitted) to threaded comments. */
export function convertNotesToComments(
  workbook: SheetWorkbook,
  input: { id?: string | undefined },
) {
  const targets = input.id ? workbook.notes.filter((n) => n.id === input.id) : [...workbook.notes];
  if (input.id && targets.length === 0) throw new Error(`Unknown note ${input.id}`);
  // Validate every target before mutating: a note on a deleted sheet must
  // not leave earlier notes converted-but-not-removed, or a retry would
  // duplicate their comments.
  for (const note of targets) sheetOrThrow(workbook, note.sheetId);
  for (const note of targets)
    addComment(workbook, {
      sheetId: note.sheetId,
      ref: note.ref,
      author: note.author,
      text: note.text,
    });
  const converted = new Set(targets.map((n) => n.id));
  workbook.notes = workbook.notes.filter((n) => !converted.has(n.id));
  return { workbook, converted: targets.length };
}
