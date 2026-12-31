import { formatA1Range } from '@dockflow/lib/sheet/format-a1-range';
import { setHyperlink } from '@dockflow/lib/sheet/set-hyperlink';
import { EMAIL_RE } from '@dockflow/lib/sheet/sheet-links';
import { clone } from '@dockflow/lib/sheet/sheet-links-clone';
import { intersects } from '@dockflow/lib/sheet/sheet-links-intersects';
import { pickSheet } from '@dockflow/lib/sheet/sheet-links-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-links-require-range';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';

/**
 * Auto-hyperlink detection: text cells whose whole value is a URL or
 * e-mail address become links (Excel typing behaviour, applied to
 * existing content). Cells already linked or holding formulas skip.
 */
export function detectHyperlinks(
  workbook: SheetWorkbook,
  input: { sheetName?: string | undefined; range?: string | undefined } = {},
): { workbook: SheetWorkbook; created: number } {
  let next = clone(workbook);
  const sheetName = pickSheet(next, input.sheetName).name;
  const bounds = input.range ? requireRange(input.range) : null;
  const sheet = pickSheet(next, sheetName);
  let created = 0;
  for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
    for (const [colKey, cell] of Object.entries(cols)) {
      const row = Number(rowKey);
      const column = Number(colKey);
      if (
        bounds &&
        (row < bounds.startRow ||
          row > bounds.endRow ||
          column < bounds.startColumn ||
          column > bounds.endColumn)
      )
        continue;
      if (cell.f || typeof cell.v !== 'string') continue;
      const text = cell.v.trim();
      const isUrl = /^(https?|ftp):\/\/[^\s]+$/i.test(text) || /^www\.[^\s]+\.[^\s]+$/i.test(text);
      if (!isUrl && !EMAIL_RE.test(text)) continue;
      const at = { startRow: row, startColumn: column, endRow: row, endColumn: column };
      if ((pickSheet(next, sheetName).hyperlinks ?? []).some((l) => intersects(l.range, at)))
        continue;
      next = setHyperlink(next, {
        sheetName,
        range: formatA1Range(at),
        target: text,
        display: text,
      }).workbook;
      created++;
    }
  }
  return { workbook: next, created };
}
