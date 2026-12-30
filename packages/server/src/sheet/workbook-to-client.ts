import type { sheetWorkbooks } from '@dockflow/client/db/schema';
import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { readValidatedPayload } from '../db/read-validated-payload';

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
