import { formatA1Range } from '@dockflow/lib/sheet/format-a1-range';
import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';

/** Parse `Sheet!A1`, `'My Sheet'!A1:B2` or a bare `A1` place target. */
export function parsePlace(
  workbook: SheetWorkbook,
  currentSheet: SheetWorksheet,
  target: string,
): { sheet: SheetWorksheet; ref: string } | null {
  const text = target.replace(/^#/, '').trim();
  const bang = text.lastIndexOf('!');
  let sheet = currentSheet;
  let refText = text;
  if (bang >= 0) {
    const rawName = text.slice(0, bang).replace(/^'|'$/g, '').replace(/''/g, "'");
    refText = text.slice(bang + 1);
    const found = Object.values(workbook.sheets).find(
      (s) => s.name.toLowerCase() === rawName.toLowerCase(),
    );
    if (!found) return null;
    sheet = found;
  }
  const range = parseA1Range(refText.replace(/\$/g, ''));
  if (!range) return null;
  return { sheet, ref: formatA1Range(range) };
}
