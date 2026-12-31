/**
 * Document §8 Mailings directory merge output.
 * Pure and junk-tolerant: a directory merge repeats the main document
 * for every included recipient in one continuous flow — no page or
 * section break per record, unlike letters. When the main document is
 * a table row the output is a single table with one row per record
 * (the §14 "table as mail-merge directory output" clause): columns are
 * chosen/renamed/aligned/width-weighted, records can be sorted and
 * grouped under group header rows with counts, the header row repeats
 * on every page of the pagination plan, and a group header is never
 * stranded as the last row of a page. Nothing is silently dropped:
 * unknown/duplicate columns, unknown sort/group fields, invalid
 * widths/alignments/page sizes and an empty recipient set all surface
 * in `issues` by name.
 */

import { matchFields, normalizeRecipientTable, type RecipientTable, renderMerge } from './mailings';

export type DirectoryAlign = 'left' | 'center' | 'right';

export interface DirectoryColumn {
  /** Recipient field name (fold-matched against the table fields). */
  field: string;
  /** Header text; defaults to the resolved field name. */
  header?: string;
  /** Relative width weight; normalised so columns sum to 100. */
  widthPercent?: number;
  align?: DirectoryAlign;
}

export interface ResolvedDirectoryColumn {
  field: string;
  header: string;
  /** Normalised share of the table width; columns sum to 100. */
  widthPercent: number;
  align: DirectoryAlign;
}

export interface DirectorySort {
  field: string;
  descending?: boolean;
}

export interface DirectoryOptions {
  /** Columns to print, in order. Defaults to every table field. */
  columns?: DirectoryColumn[];
  /** Sort included records before output (stable). */
  sortBy?: DirectorySort;
  /** Group records under a header row per distinct value of this field. */
  groupBy?: string;
  /** Label for the group whose value is blank. Default `(blank)`. */
  blankGroupLabel?: string;
  /** Emit a header row. Default true. */
  headerRow?: boolean;
  /** Repeat the header row on every page. Default true. */
  repeatHeader?: boolean;
  /** Placeholder for an empty cell. Default empty. */
  blankValue?: string;
}

export type DirectoryRow =
  | { kind: 'group'; label: string; count: number }
  | {
      kind: 'record';
      /** Index into table.records. */
      index: number;
      /** 1-based position among included records, in output order. */
      recordNumber: number;
      cells: string[];
    };

export interface DirectoryTable {
  columns: ResolvedDirectoryColumn[];
  headerRow: boolean;
  repeatHeader: boolean;
  rows: DirectoryRow[];
  /** Included records emitted. */
  recordCount: number;
  /** Groups emitted (0 when ungrouped). */
  groupCount: number;
  issues: string[];
}

export interface DirectoryPage {
  /** 1-based page number. */
  page: number;
  /** Whether the header row is printed at the top of this page. */
  header: boolean;
  rows: DirectoryRow[];
}

export interface DirectoryTextResult {
  text: string;
  /** Included records rendered into the flow. */
  recordCount: number;
  /** Records dropped by a SkipIf rule. */
  skipped: number[];
  issues: string[];
}

const ALIGNS: DirectoryAlign[] = ['left', 'center', 'right'];
const MAX_COLUMNS = 64;
const MAX_CELL = 2_000;

const dedupe = (issues: string[]): string[] => [...new Set(issues)];

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Resolve a requested field name to the table's actual field, or null. */
function resolveField(table: RecipientTable, requested: string): string | null {
  const exact = table.fields.find((field) => field === requested);
  if (exact) return exact;
  return table.fields.find((field) => fold(field) === fold(requested)) ?? null;
}

function cellValue(record: Record<string, string>, field: string): string {
  const value = record[field] ?? '';
  return value.length > MAX_CELL ? value.slice(0, MAX_CELL) : value;
}

/** Numeric-aware, diacritic-folded comparison for sort/group keys. */
function compareValues(a: string, b: string): number {
  const num = (value: string) => {
    const cleaned = value.replace(/[\s ]/g, '').replace(',', '.');
    return cleaned !== '' && Number.isFinite(Number(cleaned)) ? Number(cleaned) : null;
  };
  const na = num(a);
  const nb = num(b);
  if (na !== null && nb !== null) return na - nb;
  const fa = fold(a);
  const fb = fold(b);
  if (fa !== fb) return fa < fb ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Validate and normalise the requested columns against the table.
 * Unknown and duplicate columns are refused by name (the rest still
 * resolve); widths are proportional weights normalised to sum to 100.
 */
export function resolveDirectoryColumns(
  tableInput: RecipientTable,
  requested?: DirectoryColumn[],
): { columns: ResolvedDirectoryColumn[]; issues: string[] } {
  const table = normalizeRecipientTable(tableInput);
  const issues: string[] = [];
  const source: DirectoryColumn[] =
    requested && requested.length > 0
      ? requested.slice(0, MAX_COLUMNS)
      : table.fields.map((field) => ({ field }));
  if (requested && requested.length > MAX_COLUMNS) issues.push('too-many-columns');
  const seen = new Set<string>();
  const columns: ResolvedDirectoryColumn[] = [];
  for (const column of source) {
    const name = typeof column?.field === 'string' ? column.field.trim() : '';
    if (!name) {
      issues.push('missing-column-field');
      continue;
    }
    const field = resolveField(table, name);
    if (!field) {
      issues.push(`unknown-column: ${name}`);
      continue;
    }
    if (seen.has(field)) {
      issues.push(`duplicate-column: ${field}`);
      continue;
    }
    seen.add(field);
    let align: DirectoryAlign = 'left';
    if (column.align !== undefined) {
      if (ALIGNS.includes(column.align)) align = column.align;
      else issues.push(`invalid-align: ${field}`);
    }
    let weight = 1;
    if (column.widthPercent !== undefined) {
      if (Number.isFinite(column.widthPercent) && column.widthPercent > 0) {
        weight = column.widthPercent;
      } else {
        issues.push(`invalid-width: ${field}`);
      }
    }
    columns.push({
      field,
      header: column.header?.trim() ? column.header.trim() : field,
      widthPercent: weight,
      align,
    });
  }
  if (columns.length === 0) issues.push('no-columns');
  normalizeWidths(columns);
  return { columns, issues: dedupe(issues) };
}

/** Scale width weights to percentage shares summing to exactly 100. */
function normalizeWidths(columns: ResolvedDirectoryColumn[]): void {
  const total = columns.reduce((sum, column) => sum + column.widthPercent, 0);
  if (total <= 0) return;
  for (const column of columns) {
    column.widthPercent = Math.round((column.widthPercent / total) * 1000) / 10;
  }
  // Rounding drift lands on the widest column so shares sum to 100.
  const drift = Math.round((100 - columns.reduce((sum, c) => sum + c.widthPercent, 0)) * 10) / 10;
  if (drift !== 0 && columns.length > 0) {
    const widest = columns.reduce((a, b) => (b.widthPercent > a.widthPercent ? b : a));
    widest.widthPercent = Math.round((widest.widthPercent + drift) * 10) / 10;
  }
}

/**
 * Build the directory table: one row per included record, optionally
 * sorted (stable, numeric-aware) and grouped under per-value header
 * rows carrying their record counts. Grouping sorts by the group
 * field first; `sortBy` then orders records inside each group.
 */
export function buildDirectoryTable(
  tableInput: RecipientTable,
  options: DirectoryOptions = {},
): DirectoryTable {
  const table = normalizeRecipientTable(tableInput);
  const { columns, issues } = resolveDirectoryColumns(table, options.columns);

  let sortField: string | null = null;
  if (options.sortBy?.field) {
    sortField = resolveField(table, options.sortBy.field.trim());
    if (!sortField) issues.push(`unknown-sort-field: ${options.sortBy.field.trim()}`);
  }
  let groupField: string | null = null;
  if (options.groupBy?.trim()) {
    groupField = resolveField(table, options.groupBy.trim());
    if (!groupField) issues.push(`unknown-group-field: ${options.groupBy.trim()}`);
  }

  const included = table.records
    .map((record, index) => ({ record, index }))
    .filter(({ index }) => table.included[index]);
  if (included.length === 0) issues.push('no-included-records');

  const descending = options.sortBy?.descending === true;
  const ordered = [...included].sort((a, b) => {
    if (groupField) {
      const byGroup = compareValues(
        cellValue(a.record, groupField),
        cellValue(b.record, groupField),
      );
      if (byGroup !== 0) return byGroup;
    }
    if (sortField) {
      const bySort = compareValues(cellValue(a.record, sortField), cellValue(b.record, sortField));
      if (bySort !== 0) return descending ? -bySort : bySort;
    }
    return a.index - b.index;
  });

  const blankValue = options.blankValue ?? '';
  const blankGroupLabel = options.blankGroupLabel?.trim() || '(blank)';
  const rows: DirectoryRow[] = [];
  let groupCount = 0;
  let currentGroup: string | null = null;
  let groupRow: Extract<DirectoryRow, { kind: 'group' }> | null = null;
  ordered.forEach(({ record, index }, position) => {
    if (groupField) {
      const label = cellValue(record, groupField).trim() || blankGroupLabel;
      if (label !== currentGroup) {
        currentGroup = label;
        groupCount++;
        groupRow = { kind: 'group', label, count: 0 };
        rows.push(groupRow);
      }
      if (groupRow) groupRow.count++;
    }
    rows.push({
      kind: 'record',
      index,
      recordNumber: position + 1,
      cells: columns.map((column) => cellValue(record, column.field) || blankValue),
    });
  });

  return {
    columns,
    headerRow: options.headerRow !== false,
    repeatHeader: options.repeatHeader !== false,
    rows,
    recordCount: ordered.length,
    groupCount,
    issues: dedupe(issues),
  };
}

const escapeMarkdownCell = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');

/** Render the directory table as a Markdown table (group rows bold). */
export function renderDirectoryMarkdown(directory: DirectoryTable): string {
  if (directory.columns.length === 0) return '';
  const lines: string[] = [];
  if (directory.headerRow) {
    lines.push(`| ${directory.columns.map((c) => escapeMarkdownCell(c.header)).join(' | ')} |`);
    lines.push(
      `| ${directory.columns
        .map((c) => (c.align === 'center' ? ':---:' : c.align === 'right' ? '---:' : '---'))
        .join(' | ')} |`,
    );
  }
  for (const row of directory.rows) {
    if (row.kind === 'group') {
      const cells = directory.columns.map((_, i) =>
        i === 0 ? `**${escapeMarkdownCell(row.label)} (${row.count})**` : '',
      );
      lines.push(`| ${cells.join(' | ')} |`);
    } else {
      lines.push(`| ${row.cells.map(escapeMarkdownCell).join(' | ')} |`);
    }
  }
  return lines.join('\n');
}

/**
 * Render the directory table as aligned plain text. Column widths come
 * from the widest cell, capped so one long value cannot blow the page;
 * over-cap cells are truncated with an ellipsis.
 */
export function renderDirectoryText(
  directory: DirectoryTable,
  options: { maxColumnWidth?: number } = {},
): string {
  if (directory.columns.length === 0) return '';
  const cap =
    options.maxColumnWidth !== undefined &&
    Number.isFinite(options.maxColumnWidth) &&
    options.maxColumnWidth >= 4
      ? Math.floor(options.maxColumnWidth)
      : 32;
  const widths = directory.columns.map((column, i) => {
    let width = directory.headerRow ? column.header.length : 0;
    for (const row of directory.rows) {
      if (row.kind === 'record') width = Math.max(width, (row.cells[i] ?? '').length);
    }
    return Math.min(Math.max(width, 1), cap);
  });
  const fit = (value: string, i: number) => {
    const width = widths[i] as number;
    const flat = value.replace(/\r?\n/g, ' ');
    const clipped = flat.length > width ? `${flat.slice(0, width - 1)}…` : flat;
    const align = directory.columns[i]?.align ?? 'left';
    if (align === 'right') return clipped.padStart(width);
    if (align === 'center') {
      const left = Math.floor((width - clipped.length) / 2);
      return `${' '.repeat(left)}${clipped}`.padEnd(width);
    }
    return clipped.padEnd(width);
  };
  const lines: string[] = [];
  if (directory.headerRow) {
    lines.push(
      directory.columns
        .map((c, i) => fit(c.header, i))
        .join('  ')
        .trimEnd(),
    );
    lines.push(widths.map((width) => '-'.repeat(width)).join('  '));
  }
  for (const row of directory.rows) {
    if (row.kind === 'group') lines.push(`${row.label} (${row.count})`);
    else
      lines.push(
        row.cells
          .map((cell, i) => fit(cell, i))
          .join('  ')
          .trimEnd(),
      );
  }
  return lines.join('\n');
}

/**
 * Split the directory rows into pages of `rowsPerPage` body rows. The
 * header repeats per the directory's `repeatHeader` (first page always
 * carries it when `headerRow` is on), and a group header is never the
 * last row of a page — it moves with its first record.
 */
export function paginateDirectory(
  directory: DirectoryTable,
  rowsPerPage: number,
): { pages: DirectoryPage[]; issues: string[] } {
  const issues: string[] = [];
  if (!Number.isFinite(rowsPerPage) || rowsPerPage < 1) {
    return { pages: [], issues: ['invalid-rows-per-page'] };
  }
  const size = Math.floor(rowsPerPage);
  const pages: DirectoryPage[] = [];
  let current: DirectoryRow[] = [];
  const flush = () => {
    if (current.length === 0) return;
    pages.push({
      page: pages.length + 1,
      header: directory.headerRow && (pages.length === 0 || directory.repeatHeader),
      rows: current,
    });
    current = [];
  };
  for (const row of directory.rows) {
    if (current.length >= size) flush();
    // Keep a group header with its first record: if it would land as
    // the page's last row, start the next page with it instead.
    if (row.kind === 'group' && current.length === size - 1 && size > 1) flush();
    current.push(row);
  }
  flush();
  if (pages.length === 0) issues.push('no-rows-to-paginate');
  return { pages, issues };
}

/**
 * Merge to a directory document: the template repeats for every
 * included recipient in one continuous flow joined by `separator`
 * (default a blank line) — no page/section break per record. SkipIf
 * rules drop records by name in `skipped`; entries that render blank
 * are dropped unless `keepBlankEntries` is set.
 */
export function mergeDirectory(
  template: string,
  tableInput: RecipientTable,
  options: {
    separator?: string;
    sortBy?: DirectorySort;
    keepBlankEntries?: boolean;
  } = {},
): DirectoryTextResult {
  const table = normalizeRecipientTable(tableInput);
  const issues: string[] = [];
  if (!template.trim()) issues.push('empty-template');
  let sortField: string | null = null;
  if (options.sortBy?.field) {
    sortField = resolveField(table, options.sortBy.field.trim());
    if (!sortField) issues.push(`unknown-sort-field: ${options.sortBy.field.trim()}`);
  }
  const included = table.records
    .map((record, index) => ({ record, index }))
    .filter(({ index }) => table.included[index]);
  if (included.length === 0) issues.push('no-included-records');
  const descending = options.sortBy?.descending === true;
  const ordered = sortField
    ? [...included].sort((a, b) => {
        const bySort = compareValues(
          cellValue(a.record, sortField as string),
          cellValue(b.record, sortField as string),
        );
        return bySort !== 0 ? (descending ? -bySort : bySort) : a.index - b.index;
      })
    : included;
  const mapping = matchFields(table.fields);
  const entries: string[] = [];
  const skipped: number[] = [];
  ordered.forEach(({ record, index }, position) => {
    const text = renderMerge(template, record, { mapping, recordNumber: position + 1 });
    if (text === null) skipped.push(index);
    else if (text.trim() || options.keepBlankEntries) entries.push(text);
  });
  if (ordered.length > 0 && entries.length === 0) issues.push('no-entries-rendered');
  return {
    text: entries.join(options.separator ?? '\n\n'),
    recordCount: entries.length,
    skipped,
    issues: dedupe(issues),
  };
}

/** Static catalogue for panels/auto-MCP: alignments and output shapes. */
export function directoryCatalogue() {
  return {
    aligns: [...ALIGNS],
    outputs: ['table', 'markdown', 'text', 'paged', 'continuous'] as const,
    defaults: { headerRow: true, repeatHeader: true, separator: '\n\n' },
  };
}
