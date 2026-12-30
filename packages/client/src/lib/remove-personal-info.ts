import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { PERSONAL_FIELDS } from '@dockflow/plugin-sheet/functions/sheet-workbook-file';

/** Strip personal info + custom properties; returns a new workbook. */
export function removePersonalInfo(workbook: SheetWorkbook): SheetWorkbook {
  const properties = { ...workbook.properties };
  for (const field of PERSONAL_FIELDS) delete properties[field];
  return { ...workbook, properties, customProperties: [] };
}
