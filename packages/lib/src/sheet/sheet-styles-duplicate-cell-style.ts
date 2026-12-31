import type { SheetCellStyle, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { cellStyleCatalogue } from '@dockflow/lib/sheet/sheet-styles-cell-style-catalogue';
import { findStyle } from '@dockflow/lib/sheet/sheet-styles-find-style';
import { sameName } from '@dockflow/lib/sheet/sheet-styles-same-name';
import { upsertCellStyle } from '@dockflow/lib/sheet/sheet-styles-upsert-cell-style';

export function duplicateCellStyle(
  workbook: SheetWorkbook,
  options: { styleName: string; newName?: string | undefined },
): { workbook: SheetWorkbook; style: SheetCellStyle } {
  const source = findStyle(workbook, options.styleName);
  let name = options.newName?.trim() || `${source.name} Copy`;
  const taken = (candidate: string) =>
    cellStyleCatalogue(workbook).styles.some((s) => sameName(s.name, candidate));
  if (options.newName && taken(name)) throw new Error(`Cell style already exists: ${name}`);
  let counter = 2;
  while (taken(name)) name = `${source.name} Copy ${counter++}`;
  return upsertCellStyle(workbook, {
    name,
    category: 'Custom',
    patch: structuredClone(source.patch),
    ...(source.protection ? { protection: source.protection } : {}),
  });
}
