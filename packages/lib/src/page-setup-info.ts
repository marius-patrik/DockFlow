import { base64ByteLength } from '@dockflow/lib/base64-byte-length';
import { formatA1Range } from '@dockflow/lib/format-a1-range';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { PAPER_SIZES, type PageSetupInfo } from '@dockflow/lib/sheet/sheet-page-setup';
import { pickSheet } from '@dockflow/lib/sheet-page-setup-pick-sheet';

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
