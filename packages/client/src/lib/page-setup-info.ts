import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { PAPER_SIZES, type PageSetupInfo } from '@dockflow/plugin-sheet/functions/sheet-page-setup';
import { base64ByteLength } from './base64-byte-length';
import { formatA1Range } from './format-a1-range';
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
    backgroundPicture: setup.backgroundPicture
      ? {
          name: setup.backgroundPicture.name,
          mediaType: setup.backgroundPicture.mediaType,
          bytes: base64ByteLength(setup.backgroundPicture.dataBase64),
        }
      : undefined,
    summary: `${paper} ${setup.orientation}, ${scaling}`,
  };
}
