import type { SheetWorkbook } from './sheet-model';
import { PERSONAL_FIELDS } from './sheet-workbook-file';

/** Strip personal info + custom properties; returns a new workbook. */
export function removePersonalInfo(workbook: SheetWorkbook): SheetWorkbook {
  const properties = { ...workbook.properties };
  for (const field of PERSONAL_FIELDS) delete properties[field];
  return { ...workbook, properties, customProperties: [] };
}
