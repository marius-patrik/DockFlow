import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseDelimited } from './parse-delimited';
import { withComputedValues } from './sheet-calc';

export function delimitedToWorkbook(
  text: string,
  name: string,
  delimiter: ',' | '\t',
): SheetWorkbook {
  const workbook = blankWorkbook(name);
  const sheet = workbook.sheets['sheet-1']!;
  const rows = parseDelimited(text, delimiter).slice(0, 100_000);
  sheet.rowCount = Math.max(1000, rows.length);
  sheet.columnCount = Math.max(26, ...rows.map((r) => r.length));
  rows.forEach((cells, r) => {
    cells.forEach((raw, c) => {
      if (raw === '') return;
      sheet.cellData[String(r)] ??= {};
      if (raw.startsWith('=')) sheet.cellData[String(r)]![String(c)] = { f: raw };
      else if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(raw))
        sheet.cellData[String(r)]![String(c)] = { v: Number(raw), t: 2 };
      else if (/^(TRUE|FALSE)$/i.test(raw))
        sheet.cellData[String(r)]![String(c)] = { v: raw.toUpperCase() === 'TRUE', t: 3 };
      else sheet.cellData[String(r)]![String(c)] = { v: raw, t: 1 };
    });
  });
  return withComputedValues(workbook);
}
