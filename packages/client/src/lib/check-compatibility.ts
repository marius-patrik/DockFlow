import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import {
  MODERN_FUNCTIONS,
  type SheetFileFinding,
} from '@dockflow/plugin-sheet/functions/sheet-workbook-file';
import { eachSheet } from './sheet-workbook-file-each-sheet';

export function checkCompatibility(workbook: SheetWorkbook): SheetFileFinding[] {
  const findings: SheetFileFinding[] = [];
  for (const sheet of eachSheet(workbook)) {
    if (sheet.name.length > 31)
      findings.push({
        kind: 'sheet-name-length',
        severity: 'error',
        message: `Sheet name “${sheet.name}” exceeds Excel's 31-character limit`,
        location: sheet.name,
      });
    let maxRow = 0;
    let maxCol = 0;
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      maxRow = Math.max(maxRow, Number(rowKey) + 1);
      for (const [colKey, cell] of Object.entries(cols)) {
        maxCol = Math.max(maxCol, Number(colKey) + 1);
        if (!cell.f) continue;
        for (const fn of MODERN_FUNCTIONS)
          if (new RegExp(`(^|[^A-Z0-9_.])${fn}\\s*\\(`, 'i').test(cell.f))
            findings.push({
              kind: 'modern-function',
              severity: 'warning',
              message: `${fn} is not supported in Excel 2007 and earlier`,
              location: `${sheet.name}!${columnLetters(Number(colKey))}${Number(rowKey) + 1}`,
            });
      }
    }
    if (maxRow > 65_536)
      findings.push({
        kind: 'row-limit',
        severity: 'warning',
        message: `Content reaches row ${maxRow}, beyond the .xls limit of 65,536`,
        location: sheet.name,
      });
    if (maxCol > 256)
      findings.push({
        kind: 'column-limit',
        severity: 'warning',
        message: `Content reaches column ${columnLetters(maxCol - 1)}, beyond the .xls limit of IV (256)`,
        location: sheet.name,
      });
    if (sheet.conditionalFormats.some((r) => r.type === 'duplicate' || r.type === 'unique'))
      findings.push({
        kind: 'conditional-format',
        severity: 'info',
        message: 'Duplicate/unique conditional formatting is dropped on xlsx export',
        location: sheet.name,
      });
  }
  if (workbook.customProperties.length)
    findings.push({
      kind: 'custom-properties',
      severity: 'info',
      message: 'Custom properties are kept in Dockflow; xlsx export does not write them',
      location: 'Workbook properties',
    });
  return findings;
}
