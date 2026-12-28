import { type CSSProperties, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { builtinCellStyles, listCellStyles, type SheetCellStyle } from '@/lib/sheet-cell-styles';
import type { SheetFormatPatch } from '@/lib/sheet-format';
import type { SheetWorkbook } from '@/lib/sheet-model';
import {
  BUILTIN_TABLE_STYLES,
  cellStyleCatalogue,
  type TableStyleOptions,
} from '@/lib/sheet-styles';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import type { SheetCellStyle, SheetWorkbook } from '@/lib/sheet-model';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls = 'rounded-md border px-2 py-1 text-xs hover:bg-accent';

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

type GalleryStyle = SheetCellStyle & { format?: SheetFormatPatch; builtIn?: boolean };

function previewStyle(style: GalleryStyle): CSSProperties {
  const format = style.format ?? (style.patch as SheetFormatPatch);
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

const DENSITY_KEY = 'dockflow-sheet-styles-density';
const CATEGORIES = [
  'goodBadNeutral',
  'dataModel',
  'titlesHeadings',
  'themed',
  'numberFormat',
  'custom',
] as const;

type CatalogueStyle = SheetCellStyle & { assigned: number };

interface Props {
  snapshot: () => SheetWorkbook | null;
  /** Quiet snapshot for catalogue reads (no toast). */
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  applyCellStyle: (
    workbook: SheetWorkbook,
    range: string,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  catalogue: (workbook: SheetWorkbook | null) => Promise<{ styles: CatalogueStyle[] }>;
  applyStyle: (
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
  /** Modify the selected style's colours/bold (named-style engine). */
  modifyCellStyle: (
    workbook: SheetWorkbook,
    styleName: string,
    patch: { fontColor: string; fillColor: string; bold: boolean },
  ) => Promise<{ workbook: SheetWorkbook }>;
  mergeSources: { id: number; name: string }[];
  mergeFromWorkbook: (
    workbook: SheetWorkbook,
    sourceId: number,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{ workbook: SheetWorkbook; outcomes: { name: string; action: string }[] }>;
  /** Cell-style gallery/editor/merge actions (slice 15); when present the
   * preview gallery, style editor and merge-from-saved controls render. */
  actions?: SheetStylesActions;
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
}

/**
 * Home Styles for the Sheet sidebar (slice 12): cell-style gallery,
 * custom style lifecycle, merge-from-workbook, Format-as-Table
 * gallery + options. All processing runs server-side. With the
 * slice-15 actions present it also renders the preview gallery,
 * style editor and merge-from-saved-workbook controls, deriving
 * the displayed list from the current workbook.
 */
export function SheetStylesSection(props: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1:B4');
  const [styleName, setStyleName] = useState('Good');
  const [newName, setNewName] = useState('');
  const [mergeJson, setMergeJson] = useState('');
  const [tableStyleId, setTableStyleId] = useState('medium-2');
  const [customName, setCustomName] = useState('');
  const [fontColor, setFontColor] = useState('#000000');
  const [fillColor, setFillColor] = useState('#ffff00');
  const [bold, setBold] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [onConflict, setOnConflict] = useState<'skip' | 'overwrite' | 'rename'>('skip');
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
  // Catalogue re-read after each mutation so custom styles appear.
  const [refresh, setRefresh] = useState(0);
  const workbook = useMemo(() => {
    void refresh;
    return props.peek();
  }, [props, refresh]);
  const cellStyles = useMemo(() => cellStyleCatalogue(workbook ?? undefined).styles, [workbook]);
  const categories = useMemo(() => [...new Set(cellStyles.map((s) => s.category))], [cellStyles]);
  const customTableStyles = workbook?.tableStyles ?? [];
  const [galleryStyles, setGalleryStyles] = useState<GalleryStyle[]>(() => builtinCellStyles());
  const [selected, setSelected] = useState('');
  const [editName, setEditName] = useState('');
  const [fillColor, setFillColor] = useState('');
  const [fontColor, setFontColor] = useState('');
  const [fontSize, setFontSize] = useState('');
  const [numberFormat, setNumberFormat] = useState('');
  const [bold, setBold] = useState(false);
  const [locked, setLocked] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [onConflict, setOnConflict] = useState<'skip' | 'overwrite' | 'rename'>('skip');
  const [mergeResult, setMergeResult] = useState('');
  const refreshGallery = () => {
    const current = props.snapshot();
    if (current) setGalleryStyles(listCellStyles(current));
  };
  const runGallery = (
    action: (workbook: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>,
    after?: (result: { workbook: SheetWorkbook }) => void,
  ) => {
    const current = props.snapshot();
    if (!current) return;
    void (async () => {
      try {
        const result = await action(current);
        props.apply(result.workbook);
        setGalleryStyles(listCellStyles(result.workbook));
        setRefresh((n) => n + 1);
        after?.(result);
        toast.add({ type: 'success', title: t('sheet.styles.done') });
      } catch (error) {
        toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
      }
    })();
  };
  const selectStyle = (style: GalleryStyle) => {
    setSelected(style.name);
    setEditName(style.name);
    setFillColor((style.format ?? (style.patch as SheetFormatPatch)).fillColor ?? '');
    setFontColor((style.format ?? (style.patch as SheetFormatPatch)).fontColor ?? '');
    setFontSize(
      (style.format ?? (style.patch as SheetFormatPatch)).fontSize
        ? String((style.format ?? (style.patch as SheetFormatPatch)).fontSize)
        : '',
    );
    setNumberFormat((style.format ?? (style.patch as SheetFormatPatch)).numberFormat ?? '');
    setBold(Boolean((style.format ?? (style.patch as SheetFormatPatch)).bold));
    setLocked(style.protection?.locked !== false);
    setHidden(Boolean(style.protection?.hidden));
  };
  const formFormat = (): SheetFormatPatch => {
    const existing = galleryStyles.find((style) => style.name === selected);
    return {
      ...(existing && editName === selected
        ? (existing.format ?? (existing.patch as SheetFormatPatch))
        : {}),
      bold,
      ...(fillColor ? { fillColor } : {}),
      ...(fontColor ? { fontColor } : {}),
      ...(fontSize ? { fontSize: Number(fontSize) || 11 } : {}),
      ...(numberFormat ? { numberFormat } : {}),
    };
  };
  const galleryCategories = [...new Set(galleryStyles.map((style) => style.category ?? 'Custom'))];

  const run = (
    action: (wb: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>,
    doneKey = 'sheet.styles.done',
  ) => {
    const wb = props.snapshot();
    if (!wb) return;
    void (async () => {
      try {
        const result = await action(wb);
        props.apply(result.workbook);
        setRefresh((n) => n + 1);
        toast.add({ type: 'success', title: t(doneKey) });
  upsert: (
    workbook: SheetWorkbook,
    options: {
      name: string;
      format?: SheetCellStyle['format'];
      sourceName?: string;
    },
  ) => Promise<{ workbook: SheetWorkbook }>;
  deleteStyle: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  fromSelection: (
    workbook: SheetWorkbook,
    range: string,
    name: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  mergeSources: { id: number; name: string }[];
  mergeFrom: (
    workbook: SheetWorkbook,
    sourceId: number,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{ workbook: SheetWorkbook; outcomes: { name: string; action: string }[] }>;
}

/**
 * Home Styles cell-style gallery for the Sheet sidebar
 * (docs/plans/sheet-cell-styles.md). All style processing runs
 * server-side; this renders the gallery and sends commands. Preview
 * swatches are display formatting of catalogue data only.
 */
export function SheetStylesSection({
  snapshot,
  apply,
  catalogue,
  applyStyle,
  upsert,
  deleteStyle,
  fromSelection,
  mergeSources,
  mergeFrom,
}: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1:B2');
  const [styles, setStyles] = useState<CatalogueStyle[]>([]);
  const [selected, setSelected] = useState('Good');
  const [newName, setNewName] = useState('');
  const [fontColor, setFontColor] = useState('#000000');
  const [fillColor, setFillColor] = useState('#ffff00');
  const [bold, setBold] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [onConflict, setOnConflict] = useState<'skip' | 'overwrite' | 'rename'>('skip');
  const [density, setDensity] = useState<'compact' | 'comfortable'>(() =>
    localStorage.getItem(DENSITY_KEY) === 'comfortable' ? 'comfortable' : 'compact',
  );

  const refresh = useCallback(
    (workbook: SheetWorkbook | null) => {
      void catalogue(workbook)
        .then((result) => setStyles(result.styles))
        .catch(() => setStyles([]));
    },
    [catalogue],
  );

  // Initial catalogue load only; later loads follow each operation.
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only load
  useEffect(() => {
    refresh(snapshot());
  }, []);

  const run = (action: (workbook: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>) => {
    const workbook = snapshot();
    if (!workbook) return;
    void (async () => {
      try {
        const result = await action(workbook);
        apply(result.workbook);
        refresh(result.workbook);
        toast.add({ type: 'success', title: t('sheet.styles.done') });
      } catch (error) {
        toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
      }
    })();
  };

  const optionToggles: { key: keyof TableStyleOptions; label: string }[] = [
    { key: 'headerRow', label: 'headerRow' },
    { key: 'totalRow', label: 'totalRow' },
    { key: 'bandedRows', label: 'bandedRows' },
    { key: 'bandedColumns', label: 'bandedColumns' },
    { key: 'firstColumn', label: 'firstColumn' },
    { key: 'lastColumn', label: 'lastColumn' },
    { key: 'filterButtons', label: 'filterButtons' },
  ];
  const selectedStyle = styles.find((style) => style.name === selected);
  const swatchPadding = density === 'comfortable' ? 'px-2 py-2' : 'px-1.5 py-1';

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.styles.title')}</p>
      <input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.styles.range')}
        placeholder={t('sheet.styles.range')}
      />
      <select
        className={inputCls}
        value={styleName}
        onChange={(e) => setStyleName(e.target.value)}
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
      </select>
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={range}
          onChange={(e) => setRange(e.target.value)}
          aria-label={t('sheet.styles.range')}
          placeholder={t('sheet.styles.range')}
        />
        <button
          type="button"
          className={btnCls}
          onClick={() => {
            const next = density === 'compact' ? 'comfortable' : 'compact';
            setDensity(next);
            localStorage.setItem(DENSITY_KEY, next);
          }}
        >
          {t(`sheet.styles.${density}`)}
        </button>
        <button type="button" className={btnCls} onClick={() => refresh(snapshot())}>
          {t('sheet.styles.refresh')}
        </button>
      </div>
      {CATEGORIES.map((category) => {
        const group = styles.filter((style) => (style.category ?? 'custom') === category);
        if (!group.length) return null;
        return (
          <div key={category} className="flex flex-col gap-1">
            <p className="px-1 text-xs text-muted-foreground">
              {t(`sheet.styles.category.${category}`)}
            </p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(0,1fr))] gap-1">
              {group.map((style) => (
                <button
                  key={style.name}
                  type="button"
                  aria-pressed={selected === style.name}
                  className={`min-w-0 shrink truncate rounded-md border text-left text-xs ${swatchPadding} ${
                    selected === style.name ? 'ring-2 ring-ring' : ''
                  }`}
                  style={{
                    color: style.format.fontColor ?? undefined,
                    backgroundColor: style.format.fillColor ?? undefined,
                    fontWeight: style.format.bold ? 700 : undefined,
                    fontStyle: style.format.italic ? 'italic' : undefined,
                    fontSize: style.format.fontSize
                      ? Math.min(style.format.fontSize, 15)
                      : undefined,
                    textDecoration: style.format.underline ? 'underline' : undefined,
                  }}
                  onClick={() => {
                    setSelected(style.name);
                    run((wb) => applyStyle(wb, range, style.name));
                  }}
                >
                  {style.name}
                  {style.assigned > 0 ? ` (${style.assigned})` : ''}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <input
        className={inputCls}
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        aria-label={t('sheet.styles.styleName')}
        placeholder={t('sheet.styles.styleName')}
      />
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.applyCellStyle(wb, range, styleName))}
        >
          {t('sheet.styles.applyStyle')}
          onClick={() => newName.trim() && run((wb) => fromSelection(wb, range, newName.trim()))}
        >
          {t('sheet.styles.newFromSelection')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.duplicateCellStyle(wb, styleName))}
          onClick={() =>
            newName.trim() &&
            run((wb) => upsert(wb, { name: newName.trim(), sourceName: selected }))
          }
        >
          {t('sheet.styles.duplicate')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.deleteCellStyle(wb, styleName))}
          onClick={() => run((wb) => deleteStyle(wb, selected))}
        >
          {t('sheet.styles.delete')}
        </button>
      </div>
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          aria-label={t('sheet.styles.newStyleName')}
          placeholder={t('sheet.styles.newStyleName')}
        />
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.upsertCellStyle(wb, newName || styleName, range))}
        >
          {t('sheet.styles.newFromSelection')}
        </button>
      </div>
      <textarea
        className={inputCls}
        value={mergeJson}
        onChange={(e) => setMergeJson(e.target.value)}
        aria-label={t('sheet.styles.mergeJson')}
        placeholder={t('sheet.styles.mergeJson')}
        rows={2}
      />
      <button
        type="button"
        className={btnCls}
        onClick={() =>
          run(async (wb) => {
            const source = JSON.parse(mergeJson) as SheetWorkbook;
            const result = await props.mergeCellStyles(wb, source, false);
            toast.add({
              type: 'success',
              title: t('sheet.styles.merged', {
                added: result.added.length,
                skipped: result.skipped.length,
              }),
            });
            return result;
          })
        }
      >
        {t('sheet.styles.mergeStyles')}
      </button>
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.format.fontColor')}
          placeholder={t('sheet.format.fontColor')}
        />
        <input
          className={inputCls}
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.format.fillColor')}
          placeholder={t('sheet.format.fillColor')}
        />
        <button type="button" className={btnCls} aria-pressed={bold} onClick={() => setBold(!bold)}>
          {t('sheet.format.bold')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) => props.modifyCellStyle(wb, styleName, { fontColor, fillColor, bold }))
          }
        >
          {t('sheet.styles.modify')}
        </button>
      </div>
      <p className={headCls}>{t('sheet.styles.mergeTitle')}</p>
      <div className="flex gap-1.5">
        <select
          className={inputCls}
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          aria-label={t('sheet.styles.mergeSource')}
        >
          <option value="">{t('sheet.styles.mergeSource')}</option>
          {props.mergeSources.map((source) => (
            <option key={source.id} value={source.id}>
              {source.name}
            </option>
          ))}
        </select>
        <select
          className={inputCls}
          value={onConflict}
          onChange={(e) => setOnConflict(e.target.value as typeof onConflict)}
          aria-label={t('sheet.styles.onConflict')}
        >
          <option value="skip">{t('sheet.styles.skip')}</option>
          <option value="overwrite">{t('sheet.styles.overwrite')}</option>
          <option value="rename">{t('sheet.styles.rename')}</option>
        </select>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            sourceId && run((wb) => props.mergeFromWorkbook(wb, Number(sourceId), onConflict))
          }
        >
          {t('sheet.styles.merge')}
        </button>
      </div>
      <p className={headCls}>{t('sheet.styles.tableTitle')}</p>
      <select
        className={inputCls}
        value={tableStyleId}
        onChange={(e) => setTableStyleId(e.target.value)}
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
      </select>
      <div className="flex flex-wrap gap-1.5">
        {optionToggles.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={`${btnCls} ${options[key] ? 'bg-accent' : ''}`}
            aria-pressed={options[key]}
            onClick={() => setOptions((prev) => ({ ...prev, [key]: !prev[key] }))}
          >
            {t(`sheet.styles.${label}`)}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={btnCls}
        onClick={() => run((wb) => props.applyTableStyle(wb, range, tableStyleId, options))}
      >
        {t('sheet.styles.formatAsTable')}
      </button>
      <input
        className={inputCls}
        value={customName}
        onChange={(e) => setCustomName(e.target.value)}
        aria-label={t('sheet.styles.customTableName')}
        placeholder={t('sheet.styles.customTableName')}
      />
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={headerFill}
          onChange={(e) => setHeaderFill(e.target.value)}
          aria-label={t('sheet.styles.headerFill')}
          placeholder={t('sheet.styles.headerFill')}
        />
        <input
          className={inputCls}
          value={bandFill}
          onChange={(e) => setBandFill(e.target.value)}
          aria-label={t('sheet.styles.bandFill')}
          placeholder={t('sheet.styles.bandFill')}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.format.fontColor')}
          placeholder={t('sheet.format.fontColor')}
        />
        <input
          className={inputCls}
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.format.fillColor')}
          placeholder={t('sheet.format.fillColor')}
        />
        <button type="button" className={btnCls} aria-pressed={bold} onClick={() => setBold(!bold)}>
          {t('sheet.format.bold')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              props.upsertTableStyle(wb, {
                name: customName,
                headerFill,
                headerColor: '#ffffff',
                bandFill,
            selectedStyle &&
            run((wb) =>
              upsert(wb, {
                name: selected,
                format: { ...selectedStyle.format, fontColor, fillColor, bold },
              }),
            )
          }
        >
          {t('sheet.styles.saveTableStyle')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.deleteTableStyle(wb, customName))}
        >
          {t('sheet.styles.deleteTableStyle')}
          {t('sheet.styles.modify')}
        </button>
      </div>
      <p className={headCls}>{t('sheet.styles.mergeTitle')}</p>
      <div className="flex gap-1.5">
        <select
          className={inputCls}
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          aria-label={t('sheet.styles.mergeSource')}
        >
          <option value="">{t('sheet.styles.mergeSource')}</option>
          {mergeSources.map((source) => (
            <option key={source.id} value={source.id}>
              {source.name}
            </option>
          ))}
        </select>
        <select
          className={inputCls}
          value={onConflict}
          onChange={(e) => setOnConflict(e.target.value as typeof onConflict)}
          aria-label={t('sheet.styles.onConflict')}
        >
          <option value="skip">{t('sheet.styles.skip')}</option>
          <option value="overwrite">{t('sheet.styles.overwrite')}</option>
          <option value="rename">{t('sheet.styles.rename')}</option>
        </select>
        <button
          type="button"
          className={btnCls}
          onClick={() => sourceId && run((wb) => mergeFrom(wb, Number(sourceId), onConflict))}
        >
          {t('sheet.styles.merge')}
        </button>
      </div>
      {props.actions ? (
        <>
          <div className="flex items-center gap-1.5">
            <p className={headCls}>{t('sheet.styles.title')}</p>
            <button type="button" className={btnCls} onClick={refreshGallery}>
              {t('sheet.styles.refresh')}
            </button>
          </div>
          {galleryStyles.length === 0 ? (
            <p className="px-1 text-xs text-muted-foreground">{t('sheet.styles.empty')}</p>
          ) : null}
          {galleryCategories.map((category) => (
            <div key={category} className="flex flex-col gap-1">
              <p className="px-1 text-[11px] text-muted-foreground">{category}</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
                {galleryStyles
                  .filter((style) => (style.category ?? 'Custom') === category)
                  .map((style) => (
                    <button
                      key={style.name}
                      type="button"
                      className={`min-w-0 shrink truncate rounded-md border px-1.5 py-1 text-xs whitespace-normal hover:bg-accent ${
                        selected === style.name ? 'ring-1 ring-ring' : ''
                      }`}
                      style={previewStyle(style)}
                      onClick={() => {
                        selectStyle(style);
                        runGallery(
                          (wb) =>
                            props.actions?.applyStyle(wb, range, style.name) ??
                            Promise.reject(new Error('No style actions')),
                        );
                      }}
                    >
                      {style.name}
                    </button>
                  ))}
              </div>
            </div>
          ))}
          <p className={headCls}>{t('sheet.styles.editTitle')}</p>
          <input
            className={inputCls}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            aria-label={t('sheet.styles.name')}
            placeholder={t('sheet.styles.name')}
          />
          <div className="flex gap-1.5">
            <input
              className={inputCls}
              value={fillColor}
              onChange={(e) => setFillColor(e.target.value)}
              aria-label={t('sheet.styles.fillColor')}
              placeholder={t('sheet.styles.fillColor')}
            />
            <input
              className={inputCls}
              value={fontColor}
              onChange={(e) => setFontColor(e.target.value)}
              aria-label={t('sheet.styles.fontColor')}
              placeholder={t('sheet.styles.fontColor')}
            />
            <input
              className={inputCls}
              value={fontSize}
              onChange={(e) => setFontSize(e.target.value)}
              aria-label={t('sheet.styles.fontSize')}
              placeholder={t('sheet.styles.fontSize')}
            />
          </div>
          <input
            className={inputCls}
            value={numberFormat}
            onChange={(e) => setNumberFormat(e.target.value)}
            aria-label={t('sheet.styles.numberFormat')}
            placeholder={t('sheet.styles.numberFormat')}
          />
          <div className="flex flex-wrap gap-2 px-1 text-xs">
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} />
              {t('sheet.styles.bold')}
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={locked}
                onChange={(e) => setLocked(e.target.checked)}
              />
              {t('sheet.styles.locked')}
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={hidden}
                onChange={(e) => setHidden(e.target.checked)}
              />
              {t('sheet.styles.hidden')}
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className={btnCls}
              onClick={() =>
                runGallery((wb) =>
                  props.actions
                    ? props.actions.upsert(wb, editName, formFormat(), { locked, hidden })
                    : Promise.reject(new Error('No style actions')),
                )
              }
            >
              {t('sheet.styles.save')}
            </button>
            <button
              type="button"
              className={btnCls}
              onClick={() =>
                runGallery((wb) =>
                  props.actions
                    ? props.actions.fromSelection(wb, range, editName, { locked, hidden })
                    : Promise.reject(new Error('No style actions')),
                )
              }
            >
              {t('sheet.styles.fromSelection')}
            </button>
            <button
              type="button"
              className={btnCls}
              onClick={() =>
                runGallery(
                  (wb) =>
                    props.actions
                      ? props.actions.duplicate(
                          wb,
                          selected,
                          editName && editName !== selected ? editName : undefined,
                        )
                      : Promise.reject(new Error('No style actions')),
                  (result) => {
                    const created = (result as { name?: string }).name;
                    if (created) setEditName(created);
                  },
                )
              }
            >
              {t('sheet.styles.duplicate')}
            </button>
            <button
              type="button"
              className={btnCls}
              onClick={() =>
                runGallery((wb) =>
                  props.actions
                    ? props.actions.remove(wb, selected || editName)
                    : Promise.reject(new Error('No style actions')),
                )
              }
            >
              {t('sheet.styles.delete')}
            </button>
          </div>
          {props.savedWorkbooks && props.loadSaved ? (
            <>
              <p className={headCls}>{t('sheet.styles.mergeTitle')}</p>
              <select
                className={inputCls}
                value={mergeSourceId}
                onChange={(e) => setMergeSourceId(e.target.value)}
                aria-label={t('sheet.styles.mergeSource')}
              >
                <option value="">{t('sheet.styles.mergeSource')}</option>
                {props.savedWorkbooks.map((saved) => (
                  <option key={saved.id} value={saved.id}>
                    {saved.name}
                  </option>
                ))}
              </select>
              <select
                className={inputCls}
                value={onConflict}
                onChange={(e) => setOnConflict(e.target.value as 'skip' | 'overwrite' | 'rename')}
                aria-label={t('sheet.styles.onConflict')}
              >
                <option value="skip">{t('sheet.styles.conflictSkip')}</option>
                <option value="overwrite">{t('sheet.styles.conflictOverwrite')}</option>
                <option value="rename">{t('sheet.styles.conflictRename')}</option>
              </select>
              <button
                type="button"
                className={btnCls}
                onClick={() => {
                  if (!mergeSourceId || !props.loadSaved) return;
                  void props.loadSaved(Number(mergeSourceId)).then((sourceWorkbook) =>
                    runGallery(
                      (wb) =>
                        props.actions
                          ? props.actions.merge(wb, sourceWorkbook, onConflict)
                          : Promise.reject(new Error('No style actions')),
                      (result) => {
                        const merged = result as {
                          added: string[];
                          skipped: string[];
                          overwritten: string[];
                          renamed: { from: string; to: string }[];
                        };
                        setMergeResult(
                          t('sheet.styles.mergeResult', {
                            added: merged.added.length,
                            skipped: merged.skipped.length,
                            overwritten: merged.overwritten.length,
                            renamed: merged.renamed.length,
                          }),
                        );
                      },
                    ),
                  );
                }}
              >
                {t('sheet.styles.merge')}
              </button>
              {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
