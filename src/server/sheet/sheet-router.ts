import { t } from '../procedure';
import { sheetAuditProcedures } from '../sheet-audit-procedures';
import { sheetCalculationProcedures } from '../sheet-calculation-procedures';
import { sheetForecastProcedures } from '../sheet-forecast-procedures';
import { sheetReviewProcedures } from '../sheet-review-procedures';
import { sheetViewProcedures } from '../sheet-view-procedures';
import { sheetWhatIfProcedures } from '../sheet-what-if-procedures';
import { conversionProcedures } from './conversion-procedures';
import { fileProcedures } from './file-procedures';
import { templateProcedures } from './template-procedures';
import { workbookProcedures } from './workbook-procedures';

/**
 * Sheet workbooks (docs/plans/sheet-app.md). Calculation and xlsx
 * conversion run here on the server; every procedure is an MCP tool
 * automatically (dockflow_sheet_*). Procedure order is the original
 * sheet.ts order, so MCP projection is unchanged.
 */
export const sheetRouter = t.router({
  list: workbookProcedures.list,
  get: workbookProcedures.get,
  create: workbookProcedures.create,
  update: workbookProcedures.update,
  delete: workbookProcedures.delete,
  calculate: conversionProcedures.calculate,
  importXlsx: conversionProcedures.importXlsx,
  exportXlsx: conversionProcedures.exportXlsx,
  duplicate: workbookProcedures.duplicate,
  templates: templateProcedures.templates,
  createFromTemplate: templateProcedures.createFromTemplate,
  statistics: templateProcedures.statistics,
  importDelimited: conversionProcedures.importDelimited,
  exportDelimited: conversionProcedures.exportDelimited,
  evaluateRules: conversionProcedures.evaluateRules,
  openFile: fileProcedures.openFile,
  saveFile: fileProcedures.saveFile,
  ...sheetAuditProcedures,
  ...sheetCalculationProcedures,
  ...sheetWhatIfProcedures,
  ...sheetForecastProcedures,
  ...sheetReviewProcedures,
  ...sheetViewProcedures,
});
