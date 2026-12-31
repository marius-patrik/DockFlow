import {
  blankOutline,
  type SheetWorkbook,
  type SheetWorksheet,
} from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-page-setup-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-page-setup-pick-sheet';

/** Copy page setup (incl. print area/titles/breaks) to other sheets. */
export function copyPageSetup(
  workbook: SheetWorkbook,
  options: { fromSheetName?: string | undefined; toSheetNames?: string[] | undefined } = {},
): { workbook: SheetWorkbook; copiedTo: string[] } {
  const next = clone(workbook);
  const source = pickSheet(next, options.fromSheetName);
  const targets = options.toSheetNames?.length
    ? options.toSheetNames.map((name) => pickSheet(next, name))
    : next.sheetOrder
        .map((id) => next.sheets[id])
        .filter((sheet): sheet is SheetWorksheet => Boolean(sheet) && sheet?.id !== source.id);
  const copiedTo: string[] = [];
  for (const target of targets) {
    if (target.id === source.id) continue;
    target.pageSetup = structuredClone(source.pageSetup);
    target.outline ??= blankOutline();
    target.outline.rowBreaks = [...source.outline.rowBreaks];
    copiedTo.push(target.name);
  }
  return { workbook: next, copiedTo };
}
