import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function deleteNote(workbook: SheetWorkbook, input: { id: string }) {
  if (!workbook.notes.some((n) => n.id === input.id)) throw new Error(`Unknown note ${input.id}`);
  workbook.notes = workbook.notes.filter((n) => n.id !== input.id);
  return { workbook };
}
