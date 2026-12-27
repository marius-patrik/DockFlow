import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  buildEmptyTable,
  buildQuickTable,
  buildTableBlock,
  type InsertTableSpec,
  normalizeInsertTableSpec,
  QUICK_TABLES,
  type TableAutoFit,
  type TableSeparator,
  tableBlockToText,
  textToTableRows,
} from '@/lib/document/insert-tables';

/**
 * Transient Insert > Tables bar (find/insert-bar pattern, no in-panel
 * toolbar): grid picker, Insert Table dialog fields (columns/rows,
 * AutoFit behaviour, remember dimensions), Quick Tables gallery, and
 * Convert Text to Table / Table to Text. Engine:
 * src/lib/document/insert-tables.ts; contract
 * docs/plans/document-insert-tables.md.
 */

const DIMENSIONS_KEY = 'dockflow-document-table-dimensions';
const GRID_CELLS = Array.from({ length: 8 }, (_, row) =>
  Array.from({ length: 10 }, (_, col) => ({ row, col, key: `${row}-${col}` })),
).flat();

function loadRememberedSpec(): InsertTableSpec {
  try {
    const raw = JSON.parse(localStorage.getItem(DIMENSIONS_KEY) ?? 'null');
    return normalizeInsertTableSpec(raw);
  } catch {
    return normalizeInsertTableSpec(null);
  }
}

function weekdayLabels(locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2024, 0, 1 + i))));
}

export function DocumentTableBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [spec, setSpec] = useState<InsertTableSpec>(loadRememberedSpec);
  const [gridSize, setGridSize] = useState({ rows: spec.rows, cols: spec.columns });
  const [separator, setSeparator] = useState<TableSeparator>('tabs');
  const [other, setOther] = useState(';');
  const [headerRow, setHeaderRow] = useState(true);
  const inTable = editor.isActive('table');

  const patchSpec = (patch: Partial<InsertTableSpec>) =>
    setSpec((current) => normalizeInsertTableSpec({ ...current, ...patch }));

  const insertBlock = (block: unknown) => {
    editor
      .chain()
      .focus()
      .insertContent(block as never)
      .run();
    onClose();
  };

  const insertDialogTable = () => {
    if (spec.rememberDimensions) {
      try {
        localStorage.setItem(DIMENSIONS_KEY, JSON.stringify(spec));
      } catch {
        // storage unavailable; dimensions stay session-local
      }
    }
    insertBlock(buildEmptyTable(spec));
  };

  const convertSelectionToTable = () => {
    const { from, to, empty } = editor.state.selection;
    const text = empty
      ? editor.state.selection.$from.parent.textContent
      : editor.state.doc.textBetween(from, to, '\n');
    const block = buildTableBlock(textToTableRows(text, separator, other), {
      headerRow,
      autoFit: 'window',
    });
    if (empty) insertBlock(block);
    else {
      editor
        .chain()
        .focus()
        .insertContentAt({ from, to }, block as never)
        .run();
      onClose();
    }
  };

  const convertTableToText = () => {
    const { $from } = editor.state.selection;
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      if ($from.node(depth).type.name !== 'table') continue;
      const text = tableBlockToText($from.node(depth).toJSON(), separator, other);
      const paragraphs = text.split('\n').map((line) => ({
        type: 'paragraph',
        ...(line ? { content: [{ type: 'text', text: line }] } : {}),
      }));
      editor
        .chain()
        .focus()
        .insertContentAt({ from: $from.before(depth), to: $from.after(depth) }, paragraphs as never)
        .run();
      onClose();
      return;
    }
  };

  const numberField = (
    id: string,
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (value: number) => void,
  ) => (
    <label htmlFor={id} className="flex flex-col gap-0.5 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <NumericInput
        id={id}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        className="h-7 w-20 text-xs"
        onChange={onChange}
      />
    </label>
  );

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-(--shell-background) px-2 py-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs font-medium">{t('document.insertTable', 'Insert table')}</span>
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1 text-xs"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} size={14} />
        </Button>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex flex-col gap-1">
          <div className="grid gap-0.5" style={{ gridTemplateColumns: 'repeat(10, 1.25rem)' }}>
            {GRID_CELLS.map(({ row, col, key }) => (
              <button
                key={key}
                type="button"
                aria-label={t('document.tableSize', {
                  cols: col + 1,
                  rows: row + 1,
                  defaultValue: `${col + 1} × ${row + 1} table`,
                })}
                className={`size-5 cursor-pointer rounded-[2px] border ${
                  row < gridSize.rows && col < gridSize.cols
                    ? 'border-primary bg-primary/25'
                    : 'border-border bg-background'
                }`}
                onMouseEnter={() => setGridSize({ rows: row + 1, cols: col + 1 })}
                onFocus={() => setGridSize({ rows: row + 1, cols: col + 1 })}
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .insertTable({ rows: row + 1, cols: col + 1, withHeaderRow: true })
                    .run();
                  onClose();
                }}
              />
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            {t('document.tableSize', {
              cols: gridSize.cols,
              rows: gridSize.rows,
              defaultValue: `${gridSize.cols} × ${gridSize.rows} table`,
            })}
          </span>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {numberField(
            'table-columns',
            t('document.tableColumns', 'Columns'),
            spec.columns,
            1,
            63,
            1,
            (v) => patchSpec({ columns: v }),
          )}
          {numberField('table-rows', t('document.tableRows', 'Rows'), spec.rows, 1, 500, 1, (v) =>
            patchSpec({ rows: v }),
          )}
          <label className="flex flex-col gap-0.5 text-xs">
            <span className="text-muted-foreground">{t('document.tableAutoFit', 'AutoFit')}</span>
            <select
              value={spec.autoFit}
              aria-label={t('document.tableAutoFit', 'AutoFit')}
              className="h-7 rounded-md border border-border bg-background px-1 text-xs"
              onChange={(event) => patchSpec({ autoFit: event.target.value as TableAutoFit })}
            >
              <option value="fixed">{t('document.tableAutoFitFixed', 'Fixed column width')}</option>
              <option value="contents">
                {t('document.tableAutoFitContents', 'Fit to contents')}
              </option>
              <option value="window">{t('document.tableAutoFitWindow', 'Fit to window')}</option>
            </select>
          </label>
          {spec.autoFit === 'fixed'
            ? numberField(
                'table-column-width',
                t('document.tableColumnWidth', 'Column width (cm)'),
                spec.fixedColumnWidthCm,
                0.5,
                30,
                0.1,
                (v) => patchSpec({ fixedColumnWidthCm: v }),
              )
            : null}
          <label className="flex h-7 items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={spec.rememberDimensions}
              onChange={(event) => patchSpec({ rememberDimensions: event.target.checked })}
            />
            {t('document.tableRemember', 'Remember dimensions')}
          </label>
          <Button size="sm" className="h-7 text-xs" onClick={insertDialogTable}>
            {t('document.insertTable', 'Insert table')}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs text-muted-foreground">
          {t('document.quickTables', 'Quick Tables')}:
        </span>
        {QUICK_TABLES.map((quick) => (
          <Button
            key={quick.id}
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() =>
              insertBlock(
                buildQuickTable(quick.id, { weekdayLabels: weekdayLabels(i18n.language) }),
              )
            }
          >
            {t(`document.quickTable.${quick.id}`, quick.id)}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-xs">
          <span className="text-muted-foreground">
            {t('document.tableSeparator', 'Separate text at')}
          </span>
          <select
            value={separator}
            aria-label={t('document.tableSeparator', 'Separate text at')}
            className="h-7 rounded-md border border-border bg-background px-1 text-xs"
            onChange={(event) => setSeparator(event.target.value as TableSeparator)}
          >
            <option value="paragraphs">{t('document.tableSepParagraphs', 'Paragraphs')}</option>
            <option value="tabs">{t('document.tableSepTabs', 'Tabs')}</option>
            <option value="commas">{t('document.tableSepCommas', 'Commas')}</option>
            <option value="other">{t('document.tableSepOther', 'Other')}</option>
          </select>
        </label>
        {separator === 'other' ? (
          <Input
            value={other}
            maxLength={1}
            aria-label={t('document.tableSepOther', 'Other')}
            className="h-7 w-10 text-xs"
            onChange={(event) => setOther(event.target.value)}
          />
        ) : null}
        <label className="flex h-7 items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={headerRow}
            onChange={(event) => setHeaderRow(event.target.checked)}
          />
          {t('document.tableHeaderRow', 'Header row')}
        </label>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={convertSelectionToTable}>
          {t('document.convertTextToTable', 'Convert text to table')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          disabled={!inTable}
          onClick={convertTableToText}
        >
          {t('document.convertTableToText', 'Convert table to text')}
        </Button>
      </div>
    </div>
  );
}
