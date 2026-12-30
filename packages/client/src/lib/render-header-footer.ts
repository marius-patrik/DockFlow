import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { HeaderFooterContext } from '@dockflow/plugin-sheet/functions/sheet-page-setup';
import { renderHeaderFooterText } from './render-header-footer-text';
import { pickSheet } from './sheet-page-setup-pick-sheet';

/** Pick odd/even/first header+footer for a page and render both. */
export function renderHeaderFooter(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } & HeaderFooterContext,
): {
  header: ReturnType<typeof renderHeaderFooterText>;
  footer: ReturnType<typeof renderHeaderFooterText>;
} {
  const sheet = pickSheet(workbook, options.sheetName);
  const hf = sheet.pageSetup.headerFooter;
  const first = hf.differentFirst && options.page === (sheet.pageSetup.firstPageNumber ?? 1);
  const even = !first && hf.differentOddEven && options.page % 2 === 0;
  const headerText = first ? hf.firstHeader : even ? hf.evenHeader : hf.oddHeader;
  const footerText = first ? hf.firstFooter : even ? hf.evenFooter : hf.oddFooter;
  const context = {
    ...options,
    sheetName: sheet.name,
    fileName: options.fileName ?? workbook.name,
  };
  return {
    header: renderHeaderFooterText(headerText, context),
    footer: renderHeaderFooterText(footerText, context),
  };
}
