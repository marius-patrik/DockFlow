import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetCell, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { cellAt } from '@dockflow/lib/sheet/sheet-sort-filter-cell-at';
import { clone } from '@dockflow/lib/sheet/sheet-sort-filter-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-sort-filter-pick-sheet';
import { setCell } from '@dockflow/lib/sheet/sheet-sort-filter-set-cell';

function splitDelimited(text: string, delimiters: string[], qualifier: string): string[] {
  const out: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch === qualifier) {
        if (text[i + 1] === qualifier) {
          current += qualifier;
          i++;
        } else quoted = false;
      } else current += ch;
    } else if (ch === qualifier && current === '') {
      quoted = true;
    } else if (delimiters.includes(ch)) {
      out.push(current);
      current = '';
      // Consecutive delimiters count as one (Excel option default off for
      // tabs in paste, on in wizard when chosen; wizard default here).
      while (delimiters.includes(text[i + 1] as string)) i++;
    } else current += ch;
  }
  out.push(current);
  return out;
}

function coerce(text: string, format: 'general' | 'text' | 'skip'): SheetCell | undefined {
  if (format === 'skip' || text === '') return undefined;
  if (format === 'text') return { v: text, t: 4 };
  const num = Number(text.replace(/[,%]/g, ''));
  if (text.trim() !== '' && !Number.isNaN(num) && /^[-+0-9.,eE%$]+$/.test(text.trim()))
    return { v: text.trim().endsWith('%') ? num / 100 : num, t: 2 };
  if (/^(TRUE|FALSE)$/i.test(text.trim())) return { v: text.trim().toUpperCase() === 'TRUE', t: 3 };
  return { v: text, t: 1 };
}

export function textToColumns(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    delimiters?: string[] | undefined;
    widths?: number[] | undefined;
    qualifier?: string | undefined;
    destination?: string | undefined;
    formats?: ('general' | 'text' | 'skip')[] | undefined;
  },
): { workbook: SheetWorkbook; rows: number; columns: number } {
  const range = parseA1Range(options.range);
  if (!range) return { workbook, rows: 0, columns: 0 };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const dest = options.destination ? parseA1Range(options.destination) : null;
  const destRow = dest?.startRow ?? range.startRow;
  const destColumn = dest?.startColumn ?? range.startColumn;
  const delimiters = options.delimiters?.length ? options.delimiters : [','];
  let maxColumns = 0;
  let rows = 0;
  for (let r = range.startRow; r <= range.endRow; r++) {
    const text = String(cellAt(sheet, r, range.startColumn)?.v ?? '');
    let parts: string[];
    if (options.widths?.length) {
      parts = [];
      let pos = 0;
      for (const width of options.widths) {
        parts.push(text.slice(pos, pos + width).trim());
        pos += width;
      }
      if (pos < text.length) parts.push(text.slice(pos).trim());
    } else {
      parts = splitDelimited(text, delimiters, options.qualifier ?? '"');
    }
    maxColumns = Math.max(maxColumns, parts.length);
    parts.forEach((part, i) => {
      setCell(
        sheet,
        destRow + (r - range.startRow),
        destColumn + i,
        coerce(part, options.formats?.[i] ?? 'general'),
      );
    });
    rows++;
  }
  return { workbook: next, rows, columns: maxColumns };
}
