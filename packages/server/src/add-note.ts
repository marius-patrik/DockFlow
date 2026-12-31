import type { SheetNote, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetOrThrow } from './sheet-review-sheet-or-throw';
import { uid } from './sheet-review-uid';

export function addNote(
  workbook: SheetWorkbook,
  input: {
    sheetId: string;
    ref: string;
    author: string;
    text: string;
    visible?: boolean | undefined;
  },
): { workbook: SheetWorkbook; note: SheetNote } {
  sheetOrThrow(workbook, input.sheetId);
  const note: SheetNote = {
    id: uid('note'),
    sheetId: input.sheetId,
    ref: input.ref.trim().toUpperCase(),
    author: input.author.trim(),
    text: input.text.trim(),
    visible: input.visible ?? false,
    width: 192,
    height: 72,
  };
  workbook.notes.push(note);
  return { workbook, note };
}
