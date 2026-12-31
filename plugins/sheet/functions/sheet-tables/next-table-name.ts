import type { SheetWorkbook } from '../sheet-model';
import { nameTaken } from './name-taken';

export function nextTableName(workbook: SheetWorkbook): string {
  for (let n = 1; ; n++) {
    const candidate = `Table${n}`;
    if (!nameTaken(workbook, candidate)) return candidate;
  }
}
