import type { SheetFormatPatch } from '@dockflow/lib/sheet/sheet-format';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-styles-clone';
import { sameName } from '@dockflow/lib/sheet/sheet-styles-same-name';
import { upsertCellStyle } from '@dockflow/lib/sheet/sheet-styles-upsert-cell-style';

export function mergeCellStyles(
  workbook: SheetWorkbook,
  options: { source: SheetWorkbook; overwrite?: boolean | undefined },
): { workbook: SheetWorkbook; added: string[]; overwritten: string[]; skipped: string[] } {
  let next = clone(workbook);
  const added: string[] = [];
  const overwritten: string[] = [];
  const skipped: string[] = [];
  for (const entry of options.source.cellStyles ?? []) {
    const exists = next.cellStyles.some((c) => sameName(c.name, entry.name));
    if (exists && !options.overwrite) {
      skipped.push(entry.name);
      continue;
    }
    next = upsertCellStyle(next, {
      name: entry.name,
      ...(entry.category ? { category: entry.category } : {}),
      patch: (entry.patch ?? entry.format ?? {}) as SheetFormatPatch,
      ...(entry.protection ? { protection: entry.protection } : {}),
    }).workbook;
    (exists ? overwritten : added).push(entry.name);
  }
  return { workbook: next, added, overwritten, skipped };
}
