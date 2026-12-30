import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { withComputedValues } from './sheet-calc';

/** Server CSV/TSV import/export (.agents/notes/plans/sheet-app.md slice 2). */
export function parseDelimited(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}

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
