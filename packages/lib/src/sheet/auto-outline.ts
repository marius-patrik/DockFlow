import { outlineInfo } from '@dockflow/lib/sheet/outline-info';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { AGGREGATE_FORMULA } from '@dockflow/lib/sheet/sheet-outline';
import { applyHidden } from '@dockflow/lib/sheet/sheet-outline-apply-hidden';
import { clone } from '@dockflow/lib/sheet/sheet-outline-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-outline-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-outline-require-range';

/** Auto Outline: group each block a summary formula aggregates. */
export function autoOutline(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range?: string | undefined } = {},
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const bounds = options.range ? requireRange(options.range) : null;
  let groups = 0;
  for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
    const row = Number(rowKey);
    if (bounds && (row < bounds.startRow || row > bounds.endRow)) continue;
    for (const cell of Object.values(cols)) {
      const match = cell.f ? AGGREGATE_FORMULA.exec(cell.f) : null;
      if (!match) continue;
      const start = Number(match[3]) - 1;
      const end = Number(match[4]) - 1;
      // Summary directly below its block (or above when configured).
      const adjacent = sheet.outline.summaryBelow ? end === row - 1 : start === row + 1;
      if (!adjacent || end <= start) continue;
      for (let r = start; r <= end; r++) {
        const current = sheet.outline.rowLevels[String(r)] ?? 0;
        sheet.outline.rowLevels[String(r)] = Math.min(7, current + 1);
      }
      groups += 1;
      break;
    }
  }
  applyHidden(sheet);
  return { workbook: next, groups, info: outlineInfo(next, options) };
}

/* ------------------------------------------------------------------ */
/* Subtotals                                                           */
