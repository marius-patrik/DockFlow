import { pickSheet } from '@dockflow/lib/sheet-page-setup-pick-sheet';
import { formatA1Range } from './format-a1-range';
import { parseA1Range } from './parse-a1-range';
import type { SheetRange } from './sheet-a1-range';
import type { SheetWorkbook } from './sheet-model';
import { clone } from './sheet-page-setup-clone';

function requirePrintRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid print area range: ${text}`);
  if (
    /^\$?[A-Za-z]{1,3}(:\$?[A-Za-z]{1,3})?$/.test(text.trim()) ||
    /^\$?\d+(:\$?\d+)?$/.test(text.trim())
  )
    throw new Error(`Print area must be a bounded range: ${text}`);
  return range;
}

/** Set (ranges given) or clear (empty/omitted) the print area. */
export function setPrintArea(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; ranges?: string[] | undefined },
): { workbook: SheetWorkbook; printAreaRefs: string[] } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  sheet.pageSetup.printArea = (options.ranges ?? []).map(requirePrintRange);
  return { workbook: next, printAreaRefs: sheet.pageSetup.printArea.map(formatA1Range) };
}
