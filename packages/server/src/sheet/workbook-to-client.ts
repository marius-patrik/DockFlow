import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { readValidatedPayload } from '../db/read-validated-payload';
import type { sheetWorkbooks } from '../db/schema';

export function workbookToClient(row: typeof sheetWorkbooks.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    workbook: readValidatedPayload(
      'sheet_workbooks',
      row.schemaVersion,
      row.workbook,
      sheetWorkbookSchema,
    ),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
