import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { withComputedValues } from './sheet-calc';

function escapeField(value: string, delimiter: string): string {
  return value.includes(delimiter) || /["\n\r]/.test(value)
    ? `"${value.replace(/"/g, '""')}"`
    : value;
}

export function workbookToDelimited(
  workbook: SheetWorkbook,
  delimiter: ',' | '\t',
  sheetName?: string,
): string {
  const computed = withComputedValues(workbook);
  const sheet = sheetName
    ? Object.values(computed.sheets).find((s) => s.name === sheetName)
    : computed.sheets[computed.sheetOrder[0] ?? ''];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName}`);
  let maxRow = -1;
  let maxCol = -1;
  for (const [r, cols] of Object.entries(sheet.cellData)) {
    for (const c of Object.keys(cols ?? {})) {
      maxRow = Math.max(maxRow, Number(r));
      maxCol = Math.max(maxCol, Number(c));
    }
  }
  const lines: string[] = [];
  for (let r = 0; r <= maxRow; r++) {
    const cells: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const cell = sheet.cellData[String(r)]?.[String(c)];
      const v = cell?.v;
      cells.push(
        escapeField(
          v === null || v === undefined
            ? ''
            : typeof v === 'boolean'
              ? v
                ? 'TRUE'
                : 'FALSE'
              : String(v),
          delimiter,
        ),
      );
    }
    lines.push(cells.join(delimiter));
  }
  return lines.join('\r\n');
}
