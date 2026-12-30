import type { sheetWorkbooks } from '@dockflow/client/db/schema';
import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';

export function workbookToClient(row: typeof sheetWorkbooks.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    workbook: sheetWorkbookSchema.parse(row.workbook),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
