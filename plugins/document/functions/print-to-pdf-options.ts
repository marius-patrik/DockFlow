import { planPrintJob } from './plan-print-job';
import type { PrintDocInfo } from './printing';

/** Map print settings onto PDF-export options (Print to PDF parity). */
export function printToPdfOptions(rawSettings: unknown, info: PrintDocInfo) {
  const plan = planPrintJob({ ...(rawSettings as object), printerId: 'print-to-pdf' }, info);
  return {
    paper: plan.summary.paper,
    orientation: plan.summary.orientation,
    pages: plan.selectedPages,
    scalePercent: plan.summary.scalePercent,
    pagesPerSheet: plan.settings.booklet ? 2 : plan.settings.pagesPerSheet,
    booklet: plan.settings.booklet,
    printMarkup: plan.settings.printMarkup,
    printHiddenText: plan.settings.printHiddenText,
    printBackground: plan.settings.printBackground,
    updateFields: plan.settings.updateFields,
  };
}
