import { isValidDefinedName, type SheetWorkbook } from '../sheet-model';
import { nameTaken } from './name-taken';

export function validateTableName(
  workbook: SheetWorkbook,
  name: string,
  exceptTableId?: string,
): string {
  const trimmed = name.trim();
  if (!isValidDefinedName(trimmed)) throw new Error(`Invalid table name: ${name}`);
  if (nameTaken(workbook, trimmed, exceptTableId)) {
    throw new Error(`Name already in use: ${trimmed}`);
  }
  return trimmed;
}
