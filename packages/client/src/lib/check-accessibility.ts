import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { SheetFileFinding } from '@dockflow/plugin-sheet/functions/sheet-workbook-file';
import { eachSheet } from './sheet-workbook-file-each-sheet';

export function checkAccessibility(workbook: SheetWorkbook): SheetFileFinding[] {
  const findings: SheetFileFinding[] = [];
  for (const sheet of eachSheet(workbook)) {
    if (/^Sheet\d+$/i.test(sheet.name))
      findings.push({
        kind: 'default-sheet-name',
        severity: 'warning',
        message: `Sheet still has the default name “${sheet.name}”; rename it to describe its content`,
        location: sheet.name,
      });
    const cellCount = Object.values(sheet.cellData).reduce(
      (n, cols) => n + Object.keys(cols).length,
      0,
    );
    if (cellCount === 0 && !sheet.hidden)
      findings.push({
        kind: 'blank-sheet',
        severity: 'info',
        message: `Sheet “${sheet.name}” is blank; delete it or add content`,
        location: sheet.name,
      });
    for (const merge of sheet.mergeData)
      findings.push({
        kind: 'merged-cells',
        severity: 'warning',
        message: `Merged range ${columnLetters(merge.startColumn)}${merge.startRow + 1}:${columnLetters(merge.endColumn)}${merge.endRow + 1} can confuse screen readers`,
        location: sheet.name,
      });
    for (const [rowKey, cols] of Object.entries(sheet.cellData))
      for (const [colKey, cell] of Object.entries(cols)) {
        const style =
          typeof cell.s === 'object'
            ? cell.s
            : typeof cell.s === 'string'
              ? (workbook.styles[cell.s] as Record<string, unknown> | undefined)
              : undefined;
        const font = style?.ff as Record<string, unknown> | undefined;
        const size = typeof font?.sz === 'number' ? font.sz : undefined;
        if (size !== undefined && size < 9 && cell.v !== undefined && cell.v !== null)
          findings.push({
            kind: 'small-text',
            severity: 'warning',
            message: `Text at ${size}pt is below the 9pt readability floor`,
            location: `${sheet.name}!${columnLetters(Number(colKey))}${Number(rowKey) + 1}`,
          });
      }
  }
  return findings;
}
