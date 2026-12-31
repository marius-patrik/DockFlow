import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { sheetNameError } from '@dockflow/lib/sheet/sheet-name-error';

export function uniqueSheetName(workbook: SheetWorkbook, base: string): string {
  const clean =
    base
      .replace(/[\\/?*[\]:]/g, ' ')
      .trim()
      .slice(0, 31) || 'Sheet';
  if (!sheetNameError(workbook, clean)) return clean;
  for (let n = 2; n < 1000; n++) {
    const suffix = ` (${n})`;
    const candidate = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
    if (!sheetNameError(workbook, candidate)) return candidate;
  }
  throw new Error('Could not find a free sheet name');
}

/* ------------------------------------------------------------------ */
/* Cell movement                                                       */
