import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import {
  PERSONAL_FIELDS,
  type SheetFileFinding,
} from '@dockflow/plugin-sheet/functions/sheet-workbook-file';
import { eachSheet } from './sheet-workbook-file-each-sheet';

export function inspectWorkbook(workbook: SheetWorkbook): SheetFileFinding[] {
  const findings: SheetFileFinding[] = [];
  for (const field of PERSONAL_FIELDS) {
    const value = workbook.properties[field];
    if (value?.trim())
      findings.push({
        kind: 'personal-info',
        severity: 'warning',
        message: `Personal information present: ${field} = “${value}”`,
        location: 'Workbook properties',
      });
  }
  if (workbook.customProperties.length)
    findings.push({
      kind: 'custom-properties',
      severity: 'info',
      message: `${workbook.customProperties.length} custom document properties`,
      location: 'Workbook properties',
    });
  for (const sheet of eachSheet(workbook)) {
    if (sheet.hidden)
      findings.push({
        kind: 'hidden-sheet',
        severity: 'warning',
        message: `${sheet.hidden === 2 ? 'Very hidden' : 'Hidden'} sheet “${sheet.name}”`,
        location: sheet.name,
      });
    const hiddenRows = Object.values(sheet.rowData).filter((r) => r.hd).length;
    const hiddenCols = Object.values(sheet.columnData).filter((c) => c.hd).length;
    if (hiddenRows)
      findings.push({
        kind: 'hidden-rows',
        severity: 'info',
        message: `${hiddenRows} hidden rows`,
        location: sheet.name,
      });
    if (hiddenCols)
      findings.push({
        kind: 'hidden-columns',
        severity: 'info',
        message: `${hiddenCols} hidden columns`,
        location: sheet.name,
      });
    for (const [rowKey, cols] of Object.entries(sheet.cellData))
      for (const [colKey, cell] of Object.entries(cols))
        if (cell.f && /\[[^\]]+\]/.test(cell.f))
          findings.push({
            kind: 'external-reference',
            severity: 'warning',
            message: `Formula references an external workbook: ${cell.f}`,
            location: `${sheet.name}!${columnLetters(Number(colKey))}${Number(rowKey) + 1}`,
          });
  }
  for (const defined of workbook.definedNames)
    if (defined.hidden)
      findings.push({
        kind: 'hidden-defined-name',
        severity: 'info',
        message: `Hidden defined name “${defined.name}”`,
        location: 'Name Manager',
      });
  if (workbook.final)
    findings.push({
      kind: 'final',
      severity: 'info',
      message: 'Workbook is marked as final (read-only)',
      location: 'Workbook properties',
    });
  return findings;
}
