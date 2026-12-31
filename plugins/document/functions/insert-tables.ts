/**
 * Insert > Tables (Word parity §3): Insert Table dialog spec, Convert
 * Text to Table / Table to Text, Quick Tables gallery. Pure engine
 * shared by the editor table bar and the server `document.insert.*`
 * procedures (auto-MCP) — no tiptap imports, plain Tiptap JSON blocks.
 * Contract: .agents/requirements/document-insert-tables.md.
 */

export type TableAutoFit = 'fixed' | 'contents' | 'window';

import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
export type TableSeparator = 'paragraphs' | 'tabs' | 'commas' | 'other';

export interface InsertTableSpec {
  columns: number;
  rows: number;
  autoFit: TableAutoFit;
  fixedColumnWidthCm: number;
  rememberDimensions: boolean;
}

export interface TableBlock {
  type: 'table';
  content: Array<{
    type: 'tableRow';
    content: Array<{
      type: 'tableHeader' | 'tableCell';
      attrs?: { colwidth: number[] };
      content: Array<{ type: 'paragraph'; content?: Array<{ type: 'text'; text: string }> }>;
    }>;
  }>;
}

export const PX_PER_CM = 96 / 2.54;
/** Text width the fit-to-window behaviour shares out (A4, default margins). */
export const WINDOW_WIDTH_CM = 16;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Trust boundary for dialog / procedure input; junk repairs to defaults. */
export function normalizeInsertTableSpec(
  input: PartialUndefined<InsertTableSpec> | null | undefined,
): InsertTableSpec {
  const autoFit: TableAutoFit =
    input?.autoFit === 'contents' || input?.autoFit === 'window' ? input.autoFit : 'fixed';
  return {
    columns: clampInt(input?.columns, 1, 63, 3),
    rows: clampInt(input?.rows, 1, 500, 3),
    autoFit,
    fixedColumnWidthCm: clampNumber(input?.fixedColumnWidthCm, 0.5, 30, 2.5),
    rememberDimensions: input?.rememberDimensions === true,
  };
}

/** Column width in px for an AutoFit behaviour; null = auto layout. */
export function autoFitColumnWidthPx(spec: InsertTableSpec): number | null {
  if (spec.autoFit === 'contents') return null;
  if (spec.autoFit === 'window') return Math.round((WINDOW_WIDTH_CM / spec.columns) * PX_PER_CM);
  return Math.round(spec.fixedColumnWidthCm * PX_PER_CM);
}

export interface BuildTableOptions {
  headerRow?: boolean | undefined;
  autoFit?: TableAutoFit | undefined;
  fixedColumnWidthCm?: number | undefined;
}

/** Table block from a text matrix; ragged rows pad with empty cells. */
export function buildTableBlock(cellText: string[][], options: BuildTableOptions = {}): TableBlock {
  const rows = cellText.length > 0 ? cellText : [['']];
  const columns = Math.max(1, ...rows.map((row) => row.length));
  const spec = normalizeInsertTableSpec({
    columns,
    rows: rows.length,
    autoFit: options.autoFit,
    fixedColumnWidthCm: options.fixedColumnWidthCm,
  });
  const colwidth = autoFitColumnWidthPx(spec);
  return {
    type: 'table',
    content: rows.map((row, rowIndex) => ({
      type: 'tableRow' as const,
      content: Array.from({ length: columns }, (_, colIndex) => {
        const text = row[colIndex] ?? '';
        return {
          type:
            rowIndex === 0 && options.headerRow ? ('tableHeader' as const) : ('tableCell' as const),
          ...(colwidth === null ? {} : { attrs: { colwidth: [colwidth] } }),
          content: [
            {
              type: 'paragraph' as const,
              ...(text ? { content: [{ type: 'text' as const, text }] } : {}),
            },
          ],
        };
      }),
    })),
  };
}

/** Empty table for the Insert Table dialog spec. */
export function buildEmptyTable(specInput: PartialUndefined<InsertTableSpec>): TableBlock {
  const spec = normalizeInsertTableSpec(specInput);
  const cellText = Array.from({ length: spec.rows }, () => Array(spec.columns).fill(''));
  return buildTableBlock(cellText, {
    headerRow: true,
    autoFit: spec.autoFit,
    fixedColumnWidthCm: spec.fixedColumnWidthCm,
  });
}

function splitCommaLine(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (ch === ',') {
      cells.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

/** Convert Text to Table: one row per non-blank line, padded rectangle. */
export function textToTableRows(
  text: string,
  separator: TableSeparator,
  other?: string | undefined,
): string[][] {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim() !== '');
  if (lines.length === 0) return [['']];
  const rows = lines.map((line) => {
    if (separator === 'paragraphs') return [line.trim()];
    if (separator === 'tabs') return line.split('\t').map((cell) => cell.trim());
    if (separator === 'commas') return splitCommaLine(line);
    const mark = other && other.length > 0 ? (other[0] ?? ';') : ';';
    return line.split(mark).map((cell) => cell.trim());
  });
  const columns = Math.max(1, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array(columns - row.length).fill('')]);
}

export interface AnyNode {
  type?: string | undefined;
  text?: string | undefined;
  content?: AnyNode[] | undefined;
}

function nodeText(node: AnyNode): string {
  if (node.type === 'text') return node.text ?? '';
  const parts = (node.content ?? []).map(nodeText);
  return node.type === 'paragraph' || node.type === 'heading' ? parts.join('') : parts.join(' ');
}

function csvCell(text: string): string {
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Convert Table to Text with the chosen separator. */
export function tableBlockToText(
  block: AnyNode,
  separator: TableSeparator,
  other?: string | undefined,
): string {
  const rows = (block.content ?? []).filter((row) => row.type === 'tableRow');
  const matrix = rows.map((row) =>
    (row.content ?? []).map((cell) =>
      (cell.content ?? []).map(nodeText).join(' ').replace(/\s+/g, ' ').trim(),
    ),
  );
  if (separator === 'paragraphs') return matrix.flat().join('\n');
  if (separator === 'tabs') return matrix.map((row) => row.join('\t')).join('\n');
  if (separator === 'commas') return matrix.map((row) => row.map(csvCell).join(',')).join('\n');
  const mark = other && other.length > 0 ? (other[0] ?? ';') : ';';
  return matrix.map((row) => row.join(mark)).join('\n');
}

export type QuickTableId = 'calendar' | 'tabular-list' | 'invoice' | 'agenda' | 'comparison';

export interface QuickTable {
  id: QuickTableId;
  category: 'calendars' | 'lists' | 'business';
}

export const QUICK_TABLES: QuickTable[] = [
  { id: 'calendar', category: 'calendars' },
  { id: 'tabular-list', category: 'lists' },
  { id: 'invoice', category: 'business' },
  { id: 'agenda', category: 'business' },
  { id: 'comparison', category: 'lists' },
];

export interface QuickTableParams {
  year?: number | undefined;
  month?: number | undefined; // 1-12
  /** Monday-first weekday header for the calendar. */
  weekdayLabels?: string[] | undefined;
  monthLabel?: string | undefined;
}

export const DEFAULT_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Monday-first month grid: weekday header + week rows of day numbers. */
export function calendarRows(
  year: number,
  month: number,
  weekdayLabels: string[] = DEFAULT_WEEKDAYS,
): string[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const cells: string[] = [
    ...Array(lead).fill(''),
    ...Array.from({ length: daysInMonth }, (_, i) => String(i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push('');
  const weeks: string[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const header = Array.from({ length: 7 }, (_, i) => weekdayLabels[i] ?? DEFAULT_WEEKDAYS[i] ?? '');
  return [header, ...weeks];
}

export function buildQuickTable(id: string, params: QuickTableParams = {}): TableBlock {
  const now = new Date();
  switch (id) {
    case 'calendar': {
      const year = clampInt(params.year, 1900, 2200, now.getFullYear());
      const month = clampInt(params.month, 1, 12, now.getMonth() + 1);
      return buildTableBlock(calendarRows(year, month, params.weekdayLabels), {
        headerRow: true,
        autoFit: 'window',
      });
    }
    case 'invoice':
      return buildTableBlock(
        [
          ['Item', 'Quantity', 'Unit price', 'Amount'],
          ['', '1', '', ''],
          ['', '1', '', ''],
          ['', '1', '', ''],
          ['', '', 'Subtotal', ''],
          ['', '', 'Tax', ''],
          ['', '', 'Total', ''],
        ],
        { headerRow: true, autoFit: 'window' },
      );
    case 'agenda':
      return buildTableBlock(
        [
          ['Time', 'Topic', 'Owner'],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
        ],
        { headerRow: true, autoFit: 'window' },
      );
    case 'comparison':
      return buildTableBlock(
        [
          ['', 'Option A', 'Option B'],
          ['Price', '', ''],
          ['Features', '', ''],
          ['Support', '', ''],
          ['Notes', '', ''],
        ],
        { headerRow: true, autoFit: 'window' },
      );
    default:
      return buildTableBlock(
        [
          ['Item', 'Description', 'Status'],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
        ],
        { headerRow: true, autoFit: 'window' },
      );
  }
}
