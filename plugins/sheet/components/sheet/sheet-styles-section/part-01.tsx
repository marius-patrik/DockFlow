/** Part 1 of 2 — split from ../sheet-styles-section.tsx; entry re-exports all parts. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { type CSSProperties, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetFormatPatch } from '../../../functions/sheet-format';
import type { SheetCellStyle, SheetWorkbook } from '../../../functions/sheet-model';
import {
  BUILTIN_TABLE_STYLES,
  type CellStyleEntry,
  cellStyleCatalogue,
  type TableStyleOptions,
} from '../../../functions/sheet-styles';
import { MergeControls, NamedStyleGallery, StyleGallery } from './part-02';

export const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
export const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
export const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
export const DENSITY_KEY = 'dockflow-sheet-styles-density';
export const CATEGORIES = [
  'goodBadNeutral',
  'dataModel',
  'titlesHeadings',
  'themed',
  'numberFormat',
  'custom',
] as const;

export type CatalogueStyle = SheetCellStyle & { assigned: number };

/**
 * Richer cell-style operations (slice 15). Optional: when supplied they
 * take precedence over the equivalent slice-12 props below, and they
 * unlock the format-patch editor save, duplicate-with-rename and
 * merge conflict policies that the slice-12 props cannot express.
 */
export interface SheetStylesActions {
  applyStyle: (
    workbook: SheetWorkbook,
    range: string,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  upsert: (
    workbook: SheetWorkbook,
    name: string,
    format: SheetFormatPatch,
    protection: { locked?: boolean; hidden?: boolean },
  ) => Promise<{ workbook: SheetWorkbook }>;
  duplicate: (
    workbook: SheetWorkbook,
    sourceName: string,
    name?: string,
  ) => Promise<{ workbook: SheetWorkbook; name: string }>;
  remove: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  fromSelection: (
    workbook: SheetWorkbook,
    range: string,
    name: string,
    protection: { locked?: boolean; hidden?: boolean },
  ) => Promise<{ workbook: SheetWorkbook }>;
  merge: (
    workbook: SheetWorkbook,
    sourceWorkbook: SheetWorkbook,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{
    workbook: SheetWorkbook;
    added: string[];
    skipped: string[];
    overwritten: string[];
    renamed: { from: string; to: string }[];
  }>;
}

export interface Props {
  snapshot: () => SheetWorkbook | null;
  /** Quiet snapshot for catalogue reads (no toast). */
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  applyCellStyle: (
    workbook: SheetWorkbook,
    range: string,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  upsertCellStyle: (
    workbook: SheetWorkbook,
    name: string,
    fromRange: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  duplicateCellStyle: (
    workbook: SheetWorkbook,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  deleteCellStyle: (
    workbook: SheetWorkbook,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  mergeCellStyles: (
    workbook: SheetWorkbook,
    source: SheetWorkbook,
    overwrite: boolean,
  ) => Promise<{ workbook: SheetWorkbook; added: string[]; skipped: string[] }>;
  applyTableStyle: (
    workbook: SheetWorkbook,
    range: string,
    styleId: string,
    options: TableStyleOptions,
  ) => Promise<{ workbook: SheetWorkbook }>;
  upsertTableStyle: (
    workbook: SheetWorkbook,
    style: { name: string; headerFill: string; headerColor: string; bandFill: string },
  ) => Promise<{ workbook: SheetWorkbook }>;
  deleteTableStyle: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  /** Slice-15 operations; see SheetStylesActions. */
  actions?: SheetStylesActions;
  /**
   * Named-style gallery operations (.agents/requirements/sheet-cell-styles.md):
   * when `catalogue` is supplied the categorised gallery with density
   * toggle renders below, driven by these server commands.
   */
  catalogue?: (workbook: SheetWorkbook | null) => Promise<{ styles: CatalogueStyle[] }>;
  applyStyle?: (
    workbook: SheetWorkbook,
    range: string,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  upsert?: (
    workbook: SheetWorkbook,
    options: {
      name: string;
      format?: SheetCellStyle['format'];
      sourceName?: string;
    },
  ) => Promise<{ workbook: SheetWorkbook }>;
  deleteStyle?: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  fromSelection?: (
    workbook: SheetWorkbook,
    range: string,
    name: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  mergeSources?: { id: number; name: string }[];
  mergeFrom?: (
    workbook: SheetWorkbook,
    sourceId: number,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{ workbook: SheetWorkbook; outcomes: { name: string; action: string }[] }>;
  /** Modify the selected style's colours/bold (named-style engine). */
  modifyCellStyle?: (
    workbook: SheetWorkbook,
    styleName: string,
    patch: { fontColor: string; fillColor: string; bold: boolean },
  ) => Promise<{ workbook: SheetWorkbook }>;
  mergeFromWorkbook?: (
    workbook: SheetWorkbook,
    sourceId: number,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{ workbook: SheetWorkbook; outcomes: { name: string; action: string }[] }>;
  /** Saved workbooks offered as merge sources (slice 15). */
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
}

export function previewStyle(style: CellStyleEntry): CSSProperties {
  const format = style.patch;
  const borderColor = format.border?.color ?? '#7f7f7f';
  const preset = format.border?.preset;
  return {
    backgroundColor: format.fillColor ?? undefined,
    color: format.fontColor ?? undefined,
    fontWeight: format.bold ? 700 : undefined,
    fontStyle: format.italic ? 'italic' : undefined,
    fontFamily: format.fontFamily ?? undefined,
    fontSize: format.fontSize ? Math.min(16, Math.max(10, format.fontSize)) : undefined,
    textDecoration: format.underline && format.underline !== 'none' ? 'underline' : undefined,
    textAlign:
      format.horizontal === 'center'
        ? 'center'
        : format.horizontal === 'right'
          ? 'right'
          : undefined,
    border:
      preset === 'all' || preset === 'outside' || preset === 'thickBox'
        ? `1px solid ${borderColor}`
        : undefined,
    borderBottom: preset === 'bottom' ? `2px solid ${borderColor}` : undefined,
    borderTop: preset === 'top' ? `1px solid ${borderColor}` : undefined,
  };
}

/**
 * Home Styles for the Sheet sidebar (slices 12 + 15): cell-style
 * gallery with live previews, custom style lifecycle and editor,
 * merge-from-workbook (pasted JSON or a saved workbook),
 * Format-as-Table gallery + options. All processing runs server-side.
 */
export function SheetStylesSection(props: Props) {
  const { t } = useTranslation();
  const { actions, savedWorkbooks, loadSaved } = props;
  const [range, setRange] = useState('A1:B4');
  const [styleName, setStyleName] = useState('Good');
  const [newName, setNewName] = useState('');
  // Editor form (slice 15), populated from the selected gallery style.
  const [name, setName] = useState('');
  const [fillColor, setFillColor] = useState('');
  const [fontColor, setFontColor] = useState('');
  const [fontSize, setFontSize] = useState('');
  const [numberFormat, setNumberFormat] = useState('');
  const [bold, setBold] = useState(false);
  const [locked, setLocked] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [onConflict, setOnConflict] = useState<'skip' | 'overwrite' | 'rename'>('skip');
  const [mergeResult, setMergeResult] = useState('');
  // Catalogue re-read after each mutation so custom styles appear.
  const [refresh, setRefresh] = useState(0);
  const workbook = useMemo(() => {
    void refresh;
    return props.peek();
  }, [props, refresh]);
  const cellStyles = useMemo(() => cellStyleCatalogue(workbook ?? undefined).styles, [workbook]);
  const categories = useMemo(() => [...new Set(cellStyles.map((s) => s.category))], [cellStyles]);
  const customTableStyles = workbook?.tableStyles ?? [];

  const run = <T extends { workbook: SheetWorkbook }>(
    action: (wb: SheetWorkbook) => Promise<T>,
    after?: (result: T) => void,
  ) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet styles action',
      (async () => {
        try {
          const result = await action(wb);
          props.apply(result.workbook);
          setRefresh((n) => n + 1);
          after?.(result);
          toast.add({ type: 'success', title: t('sheet.styles.done') });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };

  const select = (style: CellStyleEntry) => {
    setStyleName(style.name);
    setName(style.name);
    setFillColor(style.patch.fillColor ?? '');
    setFontColor(style.patch.fontColor ?? '');
    setFontSize(style.patch.fontSize ? String(style.patch.fontSize) : '');
    setNumberFormat(style.patch.numberFormat ?? '');
    setBold(Boolean(style.patch.bold));
    setLocked(style.protection?.locked !== false);
    setHidden(Boolean(style.protection?.hidden));
  };

  const formFormat = (): SheetFormatPatch => {
    const existing = cellStyles.find((s) => s.name === styleName);
    return {
      ...(existing && name === styleName ? existing.patch : {}),
      bold,
      ...(fillColor ? { fillColor } : {}),
      ...(fontColor ? { fontColor } : {}),
      ...(fontSize ? { fontSize: Number(fontSize) || 11 } : {}),
      ...(numberFormat ? { numberFormat } : {}),
    };
  };

  const applyStyle = (style: string) =>
    run((wb) =>
      actions ? actions.applyStyle(wb, range, style) : props.applyCellStyle(wb, range, style),
    );

  const mergeFrom = (source: SheetWorkbook) =>
    run(
      async (wb) => {
        if (actions) return actions.merge(wb, source, onConflict);
        const result = await props.mergeCellStyles(wb, source, onConflict === 'overwrite');
        return {
          ...result,
          overwritten: [] as string[],
          renamed: [] as { from: string; to: string }[],
        };
      },
      (result) => {
        setMergeResult(
          t('sheet.styles.mergeResult', {
            defaultValue:
              'Added {{added}}, skipped {{skipped}}, overwritten {{overwritten}}, renamed {{renamed}}',
            added: result.added.length,
            skipped: result.skipped.length,
            overwritten: result.overwritten.length,
            renamed: result.renamed.length,
          }),
        );
      },
    );

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.styles.title')}</p>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.styles.range')}
        placeholder={t('sheet.styles.range')}
      />
      <ChoiceSelect
        className={inputCls}
        value={styleName}
        onValueChange={(e) => {
          const style = cellStyles.find((s) => s.name === e);
          if (style) select(style);
          else setStyleName(e);
        }}
        aria-label={t('sheet.styles.cellStyle')}
      >
        {categories.map((category) => (
          <optgroup key={category} label={category}>
            {cellStyles
              .filter((s) => s.category === category)
              .map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                  {s.overridden ? ` (${t('sheet.styles.modified')})` : ''}
                </option>
              ))}
          </optgroup>
        ))}
      </ChoiceSelect>
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => applyStyle(styleName)}
        >
          {t('sheet.styles.applyStyle')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => setRefresh((n) => n + 1)}
        >
          {t('sheet.styles.refresh', { defaultValue: 'Refresh gallery' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              actions
                ? actions.duplicate(wb, styleName, name && name !== styleName ? name : undefined)
                : props.duplicateCellStyle(wb, styleName),
            )
          }
        >
          {t('sheet.styles.duplicate')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              actions ? actions.remove(wb, styleName) : props.deleteCellStyle(wb, styleName),
            )
          }
        >
          {t('sheet.styles.delete')}
        </Button>
      </div>
      <StyleGallery
        categories={categories}
        cellStyles={cellStyles}
        styleName={styleName}
        onPick={(style) => {
          select(style);
          applyStyle(style.name);
        }}
      />
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          aria-label={t('sheet.styles.newStyleName')}
          placeholder={t('sheet.styles.newStyleName')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              actions
                ? actions.fromSelection(wb, range, newName || styleName, { locked, hidden })
                : props.upsertCellStyle(wb, newName || styleName, range),
            )
          }
        >
          {t('sheet.styles.newFromSelection')}
        </Button>
      </div>
      <p className={headCls}>
        {t('sheet.styles.editTitle', { defaultValue: 'Create / modify style' })}
      </p>
      <Input
        className={inputCls}
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('sheet.styles.name', { defaultValue: 'Style name' })}
        placeholder={t('sheet.styles.name', { defaultValue: 'Style name' })}
      />
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.format.fillColor')}
          placeholder={t('sheet.format.fillColor')}
        />
        <Input
          className={inputCls}
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.format.fontColor')}
          placeholder={t('sheet.format.fontColor')}
        />
        <Input
          className={inputCls}
          value={fontSize}
          onChange={(e) => setFontSize(e.target.value)}
          aria-label={t('sheet.format.fontSize')}
          placeholder={t('sheet.format.fontSize')}
        />
      </div>
      <Input
        className={inputCls}
        value={numberFormat}
        onChange={(e) => setNumberFormat(e.target.value)}
        aria-label={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
        placeholder={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
      />
      <div className="flex flex-wrap gap-2 px-1 text-xs">
        <label className="flex items-center gap-1">
          <Checkbox checked={bold} onCheckedChange={(e) => setBold(e)} />
          {t('sheet.format.bold')}
        </label>
        <label className="flex items-center gap-1">
          <Checkbox checked={locked} onCheckedChange={(e) => setLocked(e)} />
          {t('sheet.styles.locked', { defaultValue: 'Locked' })}
        </label>
        <label className="flex items-center gap-1">
          <Checkbox checked={hidden} onCheckedChange={(e) => setHidden(e)} />
          {t('sheet.styles.hidden', { defaultValue: 'Hidden' })}
        </label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {actions ? (
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() => run((wb) => actions.upsert(wb, name, formFormat(), { locked, hidden }))}
          >
            {t('sheet.styles.save', { defaultValue: 'Save style' })}
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              actions
                ? actions.fromSelection(wb, range, name, { locked, hidden })
                : props.upsertCellStyle(wb, name || styleName, range),
            )
          }
        >
          {t('sheet.styles.fromSelection', { defaultValue: 'New from selection' })}
        </Button>
      </div>
      <MergeControls
        onConflict={onConflict}
        setOnConflict={setOnConflict}
        savedWorkbooks={savedWorkbooks}
        loadSaved={loadSaved}
        mergeFrom={mergeFrom}
        mergeResult={mergeResult}
      />
      <TableStyleControls
        range={range}
        customTableStyles={customTableStyles}
        run={run}
        applyTableStyle={props.applyTableStyle}
        upsertTableStyle={props.upsertTableStyle}
        deleteTableStyle={props.deleteTableStyle}
      />
      {props.catalogue ? <NamedStyleGallery {...props} catalogue={props.catalogue} /> : null}
    </div>
  );
}

export interface TableStyleControlsProps {
  range: string;
  customTableStyles: { name: string }[];
  run: <T extends { workbook: SheetWorkbook }>(
    action: (wb: SheetWorkbook) => Promise<T>,
    after?: (result: T) => void,
  ) => void;
  applyTableStyle: Props['applyTableStyle'];
  upsertTableStyle: Props['upsertTableStyle'];
  deleteTableStyle: Props['deleteTableStyle'];
}

/** Format-as-Table gallery, options and custom table styles (slice 12). */
export function TableStyleControls({
  range,
  customTableStyles,
  run,
  applyTableStyle,
  upsertTableStyle,
  deleteTableStyle,
}: TableStyleControlsProps) {
  const { t } = useTranslation();
  const [tableStyleId, setTableStyleId] = useState('medium-2');
  const [customName, setCustomName] = useState('');
  const [headerFill, setHeaderFill] = useState('#4472c4');
  const [bandFill, setBandFill] = useState('#d9e2f3');
  const [options, setOptions] = useState<Required<TableStyleOptions>>({
    headerRow: true,
    totalRow: false,
    bandedRows: true,
    bandedColumns: false,
    firstColumn: false,
    lastColumn: false,
    filterButtons: false,
  });
  const optionToggles: { key: keyof TableStyleOptions; label: string }[] = [
    { key: 'headerRow', label: 'headerRow' },
    { key: 'totalRow', label: 'totalRow' },
    { key: 'bandedRows', label: 'bandedRows' },
    { key: 'bandedColumns', label: 'bandedColumns' },
    { key: 'firstColumn', label: 'firstColumn' },
    { key: 'lastColumn', label: 'lastColumn' },
    { key: 'filterButtons', label: 'filterButtons' },
  ];
  return (
    <>
      <p className={headCls}>{t('sheet.styles.tableTitle')}</p>
      <ChoiceSelect
        className={inputCls}
        value={tableStyleId}
        onValueChange={(e) => setTableStyleId(e)}
        aria-label={t('sheet.styles.tableStyle')}
      >
        {(['light', 'medium', 'dark'] as const).map((kind) => (
          <optgroup key={kind} label={t(`sheet.styles.tableKind.${kind}`)}>
            {BUILTIN_TABLE_STYLES.filter((s) => s.kind === kind).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </optgroup>
        ))}
        {customTableStyles.length ? (
          <optgroup label={t('sheet.styles.tableKind.custom')}>
            {customTableStyles.map((s) => (
              <option key={s.name} value={`custom:${s.name}`}>
                {s.name}
              </option>
            ))}
          </optgroup>
        ) : null}
      </ChoiceSelect>
      <div className="flex flex-wrap gap-1.5">
        {optionToggles.map(({ key, label }) => (
          <Button
            variant="secondary"
            size="sm"
            key={key}
            type="button"
            data-highlight-active={options[key] || undefined}
            className={btnCls}
            aria-pressed={options[key]}
            onClick={() => setOptions((prev) => ({ ...prev, [key]: !prev[key] }))}
          >
            {t(`sheet.styles.${label}`)}
          </Button>
        ))}
      </div>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() => run((wb) => applyTableStyle(wb, range, tableStyleId, options))}
      >
        {t('sheet.styles.formatAsTable')}
      </Button>
      <Input
        className={inputCls}
        value={customName}
        onChange={(e) => setCustomName(e.target.value)}
        aria-label={t('sheet.styles.customTableName')}
        placeholder={t('sheet.styles.customTableName')}
      />
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={headerFill}
          onChange={(e) => setHeaderFill(e.target.value)}
          aria-label={t('sheet.styles.headerFill')}
          placeholder={t('sheet.styles.headerFill')}
        />
        <Input
          className={inputCls}
          value={bandFill}
          onChange={(e) => setBandFill(e.target.value)}
          aria-label={t('sheet.styles.bandFill')}
          placeholder={t('sheet.styles.bandFill')}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              upsertTableStyle(wb, {
                name: customName,
                headerFill,
                headerColor: '#ffffff',
                bandFill,
              }),
            )
          }
        >
          {t('sheet.styles.saveTableStyle')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => deleteTableStyle(wb, customName))}
        >
          {t('sheet.styles.deleteTableStyle')}
        </Button>
      </div>
    </>
  );
}
