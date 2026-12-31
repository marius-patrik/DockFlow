import type { PageSetup } from '@dockflow/lib/document-types';
import type { PrintJobPlan, PrintSide } from './printing';
import { resolveLayout } from './resolve-layout';

/**
 * Sheet/placement manifest the server renderer consumes. Print
 * pagination is the PDF-export pagination: same page setup and
 * resolved layout, overrides applied on top.
 */
export function printRenderManifest(plan: PrintJobPlan, pageSetup?: PageSetup) {
  const setup: PageSetup = {
    ...(pageSetup ?? {
      paper: 'a4',
      marginCm: 2.5,
      fontFamily: 'DejaVu Serif',
      fontSizePt: 11,
      header: '',
      footer: '',
      pageNumbers: true,
    }),
    paper: plan.summary.paper,
    orientation: plan.summary.orientation,
  };
  const layout = resolveLayout(setup);
  return {
    paper: plan.summary.paper,
    orientation: plan.summary.orientation,
    pageWidthCm: layout.widthCm,
    pageHeightCm: layout.heightCm,
    marginCm: setup.marginCm,
    scalePercent: plan.summary.scalePercent,
    duplex: plan.settings.duplex,
    booklet: plan.settings.booklet,
    sheets: plan.sheets.map((sheet, index) => ({
      sheet: index + 1,
      copy: sheet.copy,
      source: sheet.front.source,
      sides: [sheet.front, sheet.back]
        .filter((side): side is PrintSide => side !== null)
        .map((side) => side.placements),
    })),
  };
}
