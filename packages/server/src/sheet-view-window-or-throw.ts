import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export const windowOrThrow = (workbook: SheetWorkbook, id: string) => {
  const win = workbook.windows.find((w) => w.id === id);
  if (!win) throw new Error(`Unknown window ${id}`);
  return win;
};
