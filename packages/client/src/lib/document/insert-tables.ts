export type TableAutoFit = 'fixed' | 'contents' | 'window';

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

export interface BuildTableOptions {
  headerRow?: boolean | undefined;
  autoFit?: TableAutoFit | undefined;
  fixedColumnWidthCm?: number | undefined;
}

export interface AnyNode {
  type?: string | undefined;
  text?: string | undefined;
  content?: AnyNode[] | undefined;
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
