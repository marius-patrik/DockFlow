import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function editNote(
  workbook: SheetWorkbook,
  input: {
    id: string;
    text?: string | undefined;
    visible?: boolean | undefined;
    width?: number | undefined;
    height?: number | undefined;
  },
) {
  const note = workbook.notes.find((n) => n.id === input.id);
  if (!note) throw new Error(`Unknown note ${input.id}`);
  if (input.text !== undefined) note.text = input.text.trim();
  if (input.visible !== undefined) note.visible = input.visible;
  if (input.width !== undefined && Number.isFinite(input.width))
    note.width = Math.min(2000, Math.max(40, input.width));
  if (input.height !== undefined && Number.isFinite(input.height))
    note.height = Math.min(2000, Math.max(24, input.height));
  return { workbook, note };
}
