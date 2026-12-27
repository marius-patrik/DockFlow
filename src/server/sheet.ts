/**
 * Sheet workbooks (docs/plans/sheet-app.md). Calculation and xlsx
 * conversion run here on the server; every procedure is an MCP tool
 * automatically (dockflow_sheet_*).
 *
 * Migration barrel: the implementation lives one function per file in
 * ./sheet/ (inputs, workbook serialiser/ownership/resolution renamed
 * descriptively, workbook/conversion/template/file procedure groups in
 * original order composed by sheet-router.ts).
 */
export { sheetRouter } from './sheet/sheet-router';
