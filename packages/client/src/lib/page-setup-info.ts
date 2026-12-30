import { formatA1Range } from './format-a1-range';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { PAPER_SIZES, type PageSetupInfo } from '@dockflow/plugin-sheet/functions/sheet-page-setup';
import { pickSheet } from './sheet-page-setup-pick-sheet';

export function pageSetupInfo(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } = {},
): PageSetupInfo {
  const sheet = pickSheet(workbook, options.sheetName);
  const setup = sheet.pageSetup;
  const paper = PAPER_SIZES.find((p) => p.id === setup.paperSize)?.label ?? setup.paperSize;
  const scaling = setup.fitToPage
    ? `fit ${setup.fitToWidth || '∞'}×${setup.fitToHeight || '∞'}`
    : `${setup.scale}%`;
  return {
    sheet: sheet.name,
    setup: structuredClone(setup),
    rowBreaks: [...(sheet.outline.rowBreaks ?? [])].sort((a, b) => a - b),
    printAreaRefs: setup.printArea.map(formatA1Range),
    summary: `${paper} ${setup.orientation}, ${scaling}`,
  };
}
