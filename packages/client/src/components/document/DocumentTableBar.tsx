import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { buildEmptyTable } from '@/lib/document/build-empty-table';
import { buildQuickTable } from '@/lib/document/build-quick-table';
import { buildTableBlock } from '@/lib/document/build-table-block';
import { distributeColumnWidths } from '@/lib/document/distribute-column-widths';
import { evaluateTableFormula } from '@/lib/document/evaluate-table-formula';
import {
  type InsertTableSpec,
  QUICK_TABLES,
  type TableAutoFit,
  type TableSeparator,
} from '@/lib/document/insert-tables';
import { normalizeInsertTableSpec } from '@/lib/document/normalize-insert-table-spec';
import { normalizeTableProperties } from '@/lib/document/normalize-table-properties';
import { resolveTableStyle } from '@/lib/document/resolve-table-style';
import { sortTable } from '@/lib/document/sort-table';
import { tableBlockToText } from '@/lib/document/table-block-to-text';
import { TABLE_STYLES, type TableProperties } from '@/lib/document/tables';
import { textToTableRows } from '@/lib/document/text-to-table-rows';

/**
 * Transient Insert > Tables bar (find/insert-bar pattern, no in-panel
 * toolbar): grid picker, Insert Table dialog fields (columns/rows,
 * AutoFit behaviour, remember dimensions), Quick Tables gallery, and
 * Convert Text to Table / Table to Text. Engine:
 * packages/client/src/lib/document/insert-tables.ts; contract
 * .agents/notes/requirements/document-insert-tables.md.
 */

const DIMENSIONS_KEY = 'dockflow-document-table-dimensions';
const GRID_CELLS = Array.from({ length: 8 }, (_, row) =>
  Array.from({ length: 10 }, (_, col) => ({ row, col, key: `${row}-${col}` })),
).flat();

function loadRememberedSpec(): InsertTableSpec {
  try {
    const raw = JSON.parse(readScopedMirror(DIMENSIONS_KEY) ?? 'null');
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
  const [properties, setProperties] = useState<TableProperties>(() =>
    normalizeTableProperties(null),
  );
  const [formula, setFormula] = useState('=SUM(ABOVE)');
  const [formulaResult, setFormulaResult] = useState('');
  const inTable = editor.isActive('table');

  /** Current table as a text grid + caret cell, for engine ops. */
  const currentGrid = () => {
    const { $from } = editor.state.selection;
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      if ($from.node(depth).type.name !== 'table') continue;
      const table = $from.node(depth);
      const grid: string[][] = [];
      table.forEach((row) => {
        const cells: string[] = [];
        row.forEach((cell) => {
          cells.push(cell.textContent);
        });
        grid.push(cells);
      });
      let row = 0;
      let col = 0;
      table.forEach((rowNode, _offset, rowIndex) => {
        rowNode.forEach((_cell, _cellOffset, colIndex) => {
          if ($from.pos >= $from.start(depth) && rowIndex <= grid.length) {
            row = Math.min(rowIndex, grid.length - 1);
            col = colIndex;
          }
        });
      });
      return { grid, row, col, tablePos: $from.before(depth) };
    }
    return null;
  };

  const patchProperties = (patch: Partial<TableProperties>) =>
    setProperties((current) => normalizeTableProperties({ ...current, ...patch }));

  const applyStyle = (next: TableProperties) => {
    setProperties(next);
    const current = currentGrid();
    if (!current) return;
    const resolved = resolveTableStyle(next, current.grid.length, current.grid[0]?.length ?? 0);
    editor.commands.setCellAttribute('background', resolved[0]?.[0]?.shading ?? null);
  };

  const sortCurrentTable = () => {
    const current = currentGrid();
    if (!current) return;
    const sorted = sortTable(
      current.grid.map((row) =>
        row.map((text) => ({
          text,
          colspan: 1,
          rowspan: 1,
          shading: null,
          verticalAlign: 'top' as const,
          textDirection: 'horizontal' as const,
        })),
      ),
      [{ column: 0, direction: 'ascending', type: 'text' }],
      properties.styleOptions.headerRow,
    );
    const block = buildTableBlock(
      sorted.map((row) => row.map((cell) => cell.text)),
      { headerRow: properties.styleOptions.headerRow, autoFit: 'window' },
    );
    const { $from } = editor.state.selection;
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      if ($from.node(depth).type.name !== 'table') continue;
      editor
        .chain()
        .focus()
        .insertContentAt({ from: $from.before(depth), to: $from.after(depth) }, block as never)
        .run();
      return;
    }
  };

  const calculateFormula = () => {
    const current = currentGrid();
    if (!current) return;
    const result = evaluateTableFormula(formula, current.grid, {
      row: current.row,
      col: current.col,
    });
    setFormulaResult(result.formatted);
    if (!result.error) editor.chain().focus().insertContent(result.formatted).run();
  };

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
        writeScopedMirror(DIMENSIONS_KEY, JSON.stringify(spec));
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
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex flex-col gap-1">
          <div className="grid gap-0.5" style={{ gridTemplateColumns: 'repeat(10, 1.25rem)' }}>
            {GRID_CELLS.map(({ row, col, key }) => (
              <Button
                variant="default"
                size="default"
                key={key}
                type="button"
                aria-label={t('document.tableSize', {
                  cols: col + 1,
                  rows: row + 1,
                  defaultValue: `${col + 1} × ${row + 1} table`,
                })}
                className={`size-5 cursor-pointer rounded-xs border ${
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
      {inTable ? (
        <div className="flex flex-col gap-2 border-t border-border pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-xs">
              <span className="text-muted-foreground">
                {t('document.tableStyle', 'Table style')}
              </span>
              <select
                value={properties.styleId}
                aria-label={t('document.tableStyle', 'Table style')}
                className="h-7 rounded-md border border-border bg-background px-1 text-xs"
                onChange={(event) =>
                  applyStyle(
                    normalizeTableProperties({ ...properties, styleId: event.target.value }),
                  )
                }
              >
                {tableStyleGallery().map((group) => (
                  <optgroup
                    key={group.family}
                    label={t(`document.tableStyleFamily.${group.family}`, group.family)}
                  >
                    {group.styles.map((style) => (
                      <option key={style.id} value={style.id}>
                        {t(`document.tableStyleName.${style.id}`, style.name)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-xs">
              <span className="text-muted-foreground">
                {t('document.tableAlignment', 'Alignment')}
              </span>
              <select
                value={properties.alignment}
                aria-label={t('document.tableAlignment', 'Alignment')}
                className="h-7 rounded-md border border-border bg-background px-1 text-xs"
                onChange={(event) =>
                  patchProperties({ alignment: event.target.value as TableProperties['alignment'] })
                }
              >
                <option value="left">{t('document.tableAlignLeft', 'Left')}</option>
                <option value="center">{t('document.tableAlignCenter', 'Center')}</option>
                <option value="right">{t('document.tableAlignRight', 'Right')}</option>
              </select>
            </label>
            {(
              [
                ['headerRow', 'tableOptHeader', 'Header row'],
                ['totalRow', 'tableOptTotal', 'Total row'],
                ['bandedRows', 'tableOptBandedRows', 'Banded rows'],
                ['bandedColumns', 'tableOptBandedColumns', 'Banded columns'],
                ['firstColumn', 'tableOptFirstColumn', 'First column'],
                ['lastColumn', 'tableOptLastColumn', 'Last column'],
              ] as const
            ).map(([key, labelKey, fallback]) => (
              <label key={key} className="flex h-7 items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={properties.styleOptions[key]}
                  onChange={(event) =>
                    applyStyle(
                      normalizeTableProperties({
                        ...properties,
                        styleOptions: { ...properties.styleOptions, [key]: event.target.checked },
                      }),
                    )
                  }
                />
                {t(`document.${labelKey}`, fallback)}
              </label>
            ))}
            <label className="flex h-7 items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={properties.repeatHeaderRows}
                onChange={(event) => patchProperties({ repeatHeaderRows: event.target.checked })}
              />
              {t('document.tableRepeatHeader', 'Repeat header rows')}
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => editor.chain().focus().mergeCells().run()}
            >
              {t('document.tableMergeCells', 'Merge cells')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => editor.chain().focus().splitCell().run()}
            >
              {t('document.tableSplitCell', 'Split cell')}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={sortCurrentTable}>
              {t('document.tableSort', 'Sort')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => {
                const current = currentGrid();
                if (!current) return;
                const widths = distributeColumnWidths(current.grid[0]?.length ?? 1);
                editor.commands.setCellAttribute(
                  'colwidth',
                  widths.map((cm) => Math.round((cm * 96) / 2.54)),
                );
              }}
            >
              {t('document.tableDistribute', 'Distribute columns')}
            </Button>
            <label htmlFor="table-formula" className="flex items-center gap-1 text-xs">
              <span className="text-muted-foreground">{t('document.tableFormula', 'Formula')}</span>
              <Input
                id="table-formula"
                value={formula}
                aria-label={t('document.tableFormula', 'Formula')}
                className="h-7 w-36 text-xs"
                onChange={(event) => setFormula(event.target.value)}
              />
            </label>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={calculateFormula}>
              {t('document.tableFormulaApply', 'Calculate')}
            </Button>
            {formulaResult ? (
              <span className="text-xs text-muted-foreground">{formulaResult}</span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
