import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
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

interface Props {
  snapshot: () => SheetWorkbook | null;
  /** Quiet snapshot for catalogue reads (no toast). */
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  applyCellStyle: (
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
  apply: (workbook: SheetWorkbook) => void;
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
}

/**
 * Home Styles for the Sheet sidebar (slice 12): cell-style gallery,
 * custom style lifecycle, merge-from-workbook, Format-as-Table
 * gallery + options. All processing runs server-side.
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
    </div>
  );
}
import { type CSSProperties, useState } from 'react';
  builtinCellStyles,
  listCellStyles,
  type SheetCellStyle,
} from '@/lib/sheet-cell-styles';
import type { SheetFormatPatch } from '@/lib/sheet-format';
export interface SheetStylesActions {
  applyStyle: (
  upsert: (
    format: SheetFormatPatch,
    protection: { locked?: boolean; hidden?: boolean },
  duplicate: (
    sourceName: string,
    name?: string,
  ) => Promise<{ workbook: SheetWorkbook; name: string }>;
  remove: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  fromSelection: (
    protection: { locked?: boolean; hidden?: boolean },
  merge: (
    sourceWorkbook: SheetWorkbook,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{
    workbook: SheetWorkbook;
    added: string[];
    skipped: string[];
    overwritten: string[];
    renamed: { from: string; to: string }[];
  }>;
  actions: SheetStylesActions;
  savedWorkbooks: { id: number; name: string }[];
  loadSaved: (id: number) => Promise<SheetWorkbook>;
function previewStyle(style: SheetCellStyle): CSSProperties {
  const format = style.format;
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
 * Home Styles cell-style gallery for the Sheet sidebar (slice 15).
 * Style operations run server-side; this renders the gallery and
 * controls, deriving the displayed list from the current workbook.
export function SheetStylesSection({ snapshot, apply, actions, savedWorkbooks, loadSaved }: Props) {
  const [range, setRange] = useState('A1:B2');
  const [styles, setStyles] = useState<SheetCellStyle[]>(() => builtinCellStyles());
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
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
  const refresh = () => {
    const workbook = snapshot();
    if (workbook) setStyles(listCellStyles(workbook));
    action: (workbook: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>,
    after?: (result: { workbook: SheetWorkbook }) => void,
    const workbook = snapshot();
    if (!workbook) return;
        const result = await action(workbook);
        apply(result.workbook);
        setStyles(listCellStyles(result.workbook));
        after?.(result);
        toast.add({ type: 'success', title: t('sheet.styles.done') });
  const select = (style: SheetCellStyle) => {
    setSelected(style.name);
    setName(style.name);
    setFillColor(style.format.fillColor ?? '');
    setFontColor(style.format.fontColor ?? '');
    setFontSize(style.format.fontSize ? String(style.format.fontSize) : '');
    setNumberFormat(style.format.numberFormat ?? '');
    setBold(Boolean(style.format.bold));
    setLocked(style.protection?.locked !== false);
    setHidden(Boolean(style.protection?.hidden));
  const formFormat = (): SheetFormatPatch => {
    const existing = styles.find((s) => s.name === selected);
    return {
      ...(existing && name === selected ? existing.format : {}),
      bold,
      ...(fillColor ? { fillColor } : {}),
      ...(fontColor ? { fontColor } : {}),
      ...(fontSize ? { fontSize: Number(fontSize) || 11 } : {}),
      ...(numberFormat ? { numberFormat } : {}),
    };
  const categories = [...new Set(styles.map((s) => s.category ?? 'Custom'))];
          value={range}
          onChange={(e) => setRange(e.target.value)}
          aria-label={t('sheet.styles.range')}
          placeholder={t('sheet.styles.range')}
        <button type="button" className={btnCls} onClick={refresh}>
          {t('sheet.styles.refresh')}
      {styles.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">{t('sheet.styles.empty')}</p>
      ) : null}
      {categories.map((category) => (
        <div key={category} className="flex flex-col gap-1">
          <p className="px-1 text-[11px] text-muted-foreground">{category}</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
            {styles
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
                    select(style);
                    run((wb) => actions.applyStyle(wb, range, style.name));
                  }}
                >
                  {style.name}
                </button>
          </div>
        </div>
      ))}
      <p className={headCls}>{t('sheet.styles.editTitle')}</p>
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('sheet.styles.name')}
        placeholder={t('sheet.styles.name')}
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.styles.fillColor')}
          placeholder={t('sheet.styles.fillColor')}
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.styles.fontColor')}
          placeholder={t('sheet.styles.fontColor')}
          value={fontSize}
          onChange={(e) => setFontSize(e.target.value)}
          aria-label={t('sheet.styles.fontSize')}
          placeholder={t('sheet.styles.fontSize')}
        value={numberFormat}
        onChange={(e) => setNumberFormat(e.target.value)}
        aria-label={t('sheet.styles.numberFormat')}
        placeholder={t('sheet.styles.numberFormat')}
      <div className="flex flex-wrap gap-2 px-1 text-xs">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} />
          {t('sheet.styles.bold')}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} />
          {t('sheet.styles.locked')}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          {t('sheet.styles.hidden')}
        </label>
          onClick={() => run((wb) => actions.upsert(wb, name, formFormat(), { locked, hidden }))}
          {t('sheet.styles.save')}
          onClick={() => run((wb) => actions.fromSelection(wb, range, name, { locked, hidden }))}
          {t('sheet.styles.fromSelection')}
            run(
              (wb) => actions.duplicate(wb, selected, name && name !== selected ? name : undefined),
              (result) => {
                const created = (result as { name?: string }).name;
                if (created) setName(created);
              },
          onClick={() => run((wb) => actions.remove(wb, selected || name))}
      <p className={headCls}>{t('sheet.styles.mergeTitle')}</p>
        <select
          value={mergeSourceId}
          onChange={(e) => setMergeSourceId(e.target.value)}
          aria-label={t('sheet.styles.mergeSource')}
          <option value="">{t('sheet.styles.mergeSource')}</option>
          {savedWorkbooks.map((saved) => (
            <option key={saved.id} value={saved.id}>
              {saved.name}
            </option>
          ))}
        </select>
        <select
          value={onConflict}
          onChange={(e) => setOnConflict(e.target.value as 'skip' | 'overwrite' | 'rename')}
          aria-label={t('sheet.styles.onConflict')}
          <option value="skip">{t('sheet.styles.conflictSkip')}</option>
          <option value="overwrite">{t('sheet.styles.conflictOverwrite')}</option>
          <option value="rename">{t('sheet.styles.conflictRename')}</option>
        </select>
          onClick={() => {
            if (!mergeSourceId) return;
            void loadSaved(Number(mergeSourceId)).then((sourceWorkbook) =>
              run(
                (wb) => actions.merge(wb, sourceWorkbook, onConflict),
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
          {t('sheet.styles.merge')}
      {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
import { type CSSProperties, useMemo, useState } from 'react';
  type CellStyleEntry,
 * Richer cell-style operations (slice 15). Optional: when supplied they
 * take precedence over the equivalent slice-12 props below, and they
 * unlock the format-patch editor save, duplicate-with-rename and
 * merge conflict policies that the slice-12 props cannot express.
export interface Props {
  /** Slice-15 operations; see SheetStylesActions. */
  actions?: SheetStylesActions;
  /** Saved workbooks offered as merge sources (slice 15). */
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
function previewStyle(style: CellStyleEntry): CSSProperties {
  const format = style.patch;
 * Home Styles for the Sheet sidebar (slices 12 + 15): cell-style
 * gallery with live previews, custom style lifecycle and editor,
 * merge-from-workbook (pasted JSON or a saved workbook),
 * Format-as-Table gallery + options. All processing runs server-side.
  const { actions, savedWorkbooks, loadSaved } = props;
  // Editor form (slice 15), populated from the selected gallery style.
  const run = <T extends { workbook: SheetWorkbook }>(
    action: (wb: SheetWorkbook) => Promise<T>,
    after?: (result: T) => void,
  const select = (style: CellStyleEntry) => {
    setStyleName(style.name);
    setFillColor(style.patch.fillColor ?? '');
    setFontColor(style.patch.fontColor ?? '');
    setFontSize(style.patch.fontSize ? String(style.patch.fontSize) : '');
    setNumberFormat(style.patch.numberFormat ?? '');
    setBold(Boolean(style.patch.bold));
    const existing = cellStyles.find((s) => s.name === styleName);
      ...(existing && name === styleName ? existing.patch : {}),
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
      },
    );
        onChange={(e) => {
          const style = cellStyles.find((s) => s.name === e.target.value);
          if (style) select(style);
          else setStyleName(e.target.value);
        }}
        <button type="button" className={btnCls} onClick={() => applyStyle(styleName)}>
        <button type="button" className={btnCls} onClick={() => setRefresh((n) => n + 1)}>
          {t('sheet.styles.refresh', { defaultValue: 'Refresh gallery' })}
              actions
                ? actions.duplicate(wb, styleName, name && name !== styleName ? name : undefined)
                : props.duplicateCellStyle(wb, styleName),
              actions ? actions.remove(wb, styleName) : props.deleteCellStyle(wb, styleName),
      <StyleGallery
        categories={categories}
        cellStyles={cellStyles}
        styleName={styleName}
        onPick={(style) => {
          select(style);
          applyStyle(style.name);
        }}
              actions
                ? actions.fromSelection(wb, range, newName || styleName, { locked, hidden })
                : props.upsertCellStyle(wb, newName || styleName, range),
      <p className={headCls}>
        {t('sheet.styles.editTitle', { defaultValue: 'Create / modify style' })}
      </p>
        aria-label={t('sheet.styles.name', { defaultValue: 'Style name' })}
        placeholder={t('sheet.styles.name', { defaultValue: 'Style name' })}
          aria-label={t('sheet.format.fontSize')}
          placeholder={t('sheet.format.fontSize')}
        aria-label={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
        placeholder={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
          {t('sheet.styles.locked', { defaultValue: 'Locked' })}
          {t('sheet.styles.hidden', { defaultValue: 'Hidden' })}
        {actions ? (
            className={btnCls}
            onClick={() => run((wb) => actions.upsert(wb, name, formFormat(), { locked, hidden }))}
            {t('sheet.styles.save', { defaultValue: 'Save style' })}
              actions
                ? actions.fromSelection(wb, range, name, { locked, hidden })
                : props.upsertCellStyle(wb, name || styleName, range),
          {t('sheet.styles.fromSelection', { defaultValue: 'New from selection' })}
      <MergeControls
        onConflict={onConflict}
        setOnConflict={setOnConflict}
        savedWorkbooks={savedWorkbooks}
        loadSaved={loadSaved}
        mergeFrom={mergeFrom}
        mergeResult={mergeResult}
      <TableStyleControls
        range={range}
        customTableStyles={customTableStyles}
        run={run}
        applyTableStyle={props.applyTableStyle}
        upsertTableStyle={props.upsertTableStyle}
        deleteTableStyle={props.deleteTableStyle}
interface TableStyleControlsProps {
  range: string;
  customTableStyles: { name: string }[];
  run: <T extends { workbook: SheetWorkbook }>(
    action: (wb: SheetWorkbook) => Promise<T>,
    after?: (result: T) => void,
  ) => void;
  applyTableStyle: Props['applyTableStyle'];
  upsertTableStyle: Props['upsertTableStyle'];
  deleteTableStyle: Props['deleteTableStyle'];
/** Format-as-Table gallery, options and custom table styles (slice 12). */
function TableStyleControls({
  range,
  customTableStyles,
  run,
  applyTableStyle,
  upsertTableStyle,
  deleteTableStyle,
}: TableStyleControlsProps) {
    <>
        onClick={() => run((wb) => applyTableStyle(wb, range, tableStyleId, options))}
              upsertTableStyle(wb, {
          onClick={() => run((wb) => deleteTableStyle(wb, customName))}
    </>
interface MergeControlsProps {
  onConflict: 'skip' | 'overwrite' | 'rename';
  setOnConflict: (value: 'skip' | 'overwrite' | 'rename') => void;
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
  mergeFrom: (source: SheetWorkbook) => void;
  mergeResult: string;
/** Merge cell styles from a saved workbook or pasted workbook JSON. */
function MergeControls({
  onConflict,
  setOnConflict,
  savedWorkbooks,
  loadSaved,
  mergeResult,
}: MergeControlsProps) {
    <>
      <p className={headCls}>
        {t('sheet.styles.mergeTitle', { defaultValue: 'Merge styles from workbook' })}
      </p>
        value={onConflict}
        onChange={(e) => setOnConflict(e.target.value as 'skip' | 'overwrite' | 'rename')}
        aria-label={t('sheet.styles.onConflict', { defaultValue: 'On name conflict' })}
        <option value="skip">{t('sheet.styles.conflictSkip', { defaultValue: 'Skip' })}</option>
        <option value="overwrite">
          {t('sheet.styles.conflictOverwrite', { defaultValue: 'Overwrite' })}
        </option>
        <option value="rename">
          {t('sheet.styles.conflictRename', { defaultValue: 'Rename' })}
        </option>
      {savedWorkbooks && loadSaved ? (
        <div className="flex gap-1.5">
          <select
            className={inputCls}
            value={mergeSourceId}
            onChange={(e) => setMergeSourceId(e.target.value)}
            aria-label={t('sheet.styles.mergeSource', { defaultValue: 'Source workbook' })}
            <option value="">
              {t('sheet.styles.mergeSource', { defaultValue: 'Source workbook' })}
            {savedWorkbooks.map((saved) => (
              <option key={saved.id} value={saved.id}>
                {saved.name}
          </select>
            className={btnCls}
            onClick={() => {
              if (!mergeSourceId) return;
              void loadSaved(Number(mergeSourceId))
                .then((sourceWorkbook) => mergeFrom(sourceWorkbook))
                .catch((error: unknown) =>
                  toast.add({
                    type: 'error',
                    title: error instanceof Error ? error.message : 'Failed',
                  }),
                );
            }}
            {t('sheet.styles.merge', { defaultValue: 'Merge' })}
        onClick={() => {
          try {
            mergeFrom(JSON.parse(mergeJson) as SheetWorkbook);
          } catch (error) {
              type: 'error',
              title: error instanceof Error ? error.message : 'Failed',
        }}
    </>
interface StyleGalleryProps {
  categories: string[];
  cellStyles: CellStyleEntry[];
  styleName: string;
  onPick: (style: CellStyleEntry) => void;
/** Preview gallery: clicking a style selects it and applies it to the range. */
function StyleGallery({ categories, cellStyles, styleName, onPick }: StyleGalleryProps) {
    <>
      {cellStyles.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          {t('sheet.styles.empty', {
            defaultValue:
              'Refresh to load the style gallery. Click a style to apply it to the range.',
          })}
        </p>
              .filter((style) => style.category === category)
                    styleName === style.name ? 'ring-1 ring-ring' : ''
                  onClick={() => onPick(style)}
    </>
  const cellStyles = useMemo(() => {
    // Catalogue reads the slice-12 `patch` shape; slice-15 definitions
    // store `format`, and deleted built-ins are tombstoned — honour
    // both so the gallery matches listCellStyles (sheet-cell-styles).
    const tombstoned = new Set(
      (workbook?.deletedBuiltInCellStyles ?? []).map((n) => n.toLowerCase()),
    return cellStyleCatalogue(workbook ?? undefined)
      .styles.filter((style) => style.overridden || !tombstoned.has(style.name.toLowerCase()))
      .map((style) => {
        const stored = workbook?.cellStyles.find(
          (c) => c.name.toLowerCase() === style.name.toLowerCase(),
        return stored?.format && Object.keys(stored.format).length > 0
          ? { ...style, patch: { ...style.patch, ...stored.format } }
          : style;
      });
  }, [workbook]);
              (wb) =>
                actions
                  ? actions.duplicate(wb, styleName, name && name !== styleName ? name : undefined)
                  : props.duplicateCellStyle(wb, styleName),
import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import { builtinCellStyles, listCellStyles } from '@/lib/sheet-cell-styles';
type GalleryStyle = CellStyleEntry & { assigned?: number };
  /** Server catalogue (named-style engine) with assignment counts. */
  catalogue?: (workbook: SheetWorkbook | null) => Promise<{ styles: CatalogueStyle[] }>;
  applyStyle?: (
  upsert?: (
  deleteStyle?: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  fromSelection?: (
  mergeFrom?: (
// Union of both catalogues: slice-12 entries (patch) overlaid with
// the slice-15 gallery (materialised definitions, format, deleted
// built-in tombstones), so styles from either engine show, preview
// and apply. A non-empty slice-15 format wins over the slice-12
// patch; an empty one falls back to it. Server catalogue rows add
// assignment counts and any styles only that engine knows.
function mergedCellStyles(
  workbook: SheetWorkbook | null,
  catalogueStyles: CatalogueStyle[],
): GalleryStyle[] {
  const deleted = new Set((workbook?.deletedBuiltInCellStyles ?? []).map((n) => n.toLowerCase()));
  const byName = new Map<string, GalleryStyle>();
  for (const style of cellStyleCatalogue(workbook ?? undefined).styles) {
    if (!deleted.has(style.name.toLowerCase())) byName.set(style.name.toLowerCase(), style);
  }
  const gallery = workbook ? listCellStyles(workbook) : builtinCellStyles();
  for (const style of gallery) {
    const existing = byName.get(style.name.toLowerCase());
    const format = (style.format ?? {}) as SheetFormatPatch;
    const patch = Object.keys(format).length ? format : ((style.patch ?? {}) as SheetFormatPatch);
    const protection = style.protection ?? existing?.protection;
    byName.set(style.name.toLowerCase(), {
      name: existing?.name ?? style.name,
      category: style.category ?? existing?.category ?? 'Custom',
      builtin: style.builtIn ?? existing?.builtin ?? false,
      overridden: existing?.overridden ?? false,
      patch: Object.keys(patch).length ? patch : (existing?.patch ?? patch),
      ...(protection ? { protection } : {}),
    });
  }
  overlayCatalogueStyles(byName, catalogueStyles, deleted);
  return [...byName.values()];
function overlayCatalogueStyles(
  byName: Map<string, GalleryStyle>,
  catalogueStyles: CatalogueStyle[],
  deleted: Set<string>,
) {
  for (const style of catalogueStyles) {
    const existing = byName.get(style.name.toLowerCase());
    if (existing) {
      byName.set(style.name.toLowerCase(), { ...existing, assigned: style.assigned });
    } else if (!deleted.has(style.name.toLowerCase())) {
      const format = (style.format ?? style.patch ?? {}) as SheetFormatPatch;
      byName.set(style.name.toLowerCase(), {
        name: style.name,
        category: style.category ?? 'custom',
        builtin: style.builtIn ?? false,
        overridden: false,
        patch: format,
        assigned: style.assigned,
        ...(style.protection ? { protection: style.protection } : {}),
    }
  }
function previewStyle(style: GalleryStyle): CSSProperties {
 * gallery with live previews, density and assignment counts, custom
 * style lifecycle and editor, merge-from-workbook (pasted JSON or a
 * saved workbook), Format-as-Table gallery + options. Style
 * operations run server-side; this renders the gallery and sends
 * commands, deriving the displayed list from the current workbook.
  const { actions, savedWorkbooks, loadSaved, catalogue } = props;
  const [catalogueStyles, setCatalogueStyles] = useState<CatalogueStyle[]>([]);
  const cellStyles = useMemo(
    () => mergedCellStyles(workbook, catalogueStyles),
    [workbook, catalogueStyles],
  const selectedStyle = cellStyles.find((style) => style.name === selected);
  const refreshCatalogue = useCallback(
    (wb: SheetWorkbook | null) => {
      if (!catalogue) return;
      void catalogue(wb)
        .then((result) => setCatalogueStyles(result.styles))
        .catch(() => setCatalogueStyles([]));
    refreshCatalogue(props.peek());
        refreshCatalogue(result.workbook);
  const select = (style: GalleryStyle) => {
  const formFormat = (): SheetFormatPatch => ({
    ...(selectedStyle && name === selected ? selectedStyle.patch : {}),
    bold,
    ...(fillColor ? { fillColor } : {}),
    ...(fontColor ? { fontColor } : {}),
    ...(fontSize ? { fontSize: Number(fontSize) || 11 } : {}),
    ...(numberFormat ? { numberFormat } : {}),
  const applySelected = (styleName: string) =>
      actions
        ? actions.applyStyle(wb, range, styleName)
        : props.applyStyle
          ? props.applyStyle(wb, range, styleName)
          : props.applyCellStyle(wb, range, styleName),
  const mergeSourceList = props.mergeSources.length ? props.mergeSources : (savedWorkbooks ?? []);
            setRefresh((n) => n + 1);
            refreshCatalogue(props.peek());
        value={selected}
          else setSelected(e.target.value);
          <optgroup
            key={category}
            label={
              (CATEGORIES as readonly string[]).includes(category)
                ? t(`sheet.styles.category.${category}`)
                : category
            }
      {categories.map((category) => {
        const group = cellStyles.filter((style) => style.category === category);
              {(CATEGORIES as readonly string[]).includes(category)
                ? t(`sheet.styles.category.${category}`)
                : category}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
                  className={`min-w-0 shrink truncate rounded-md border text-left text-xs whitespace-normal hover:bg-accent ${swatchPadding} ${
                    applySelected(style.name);
                  {style.assigned ? ` (${style.assigned})` : ''}
                  {style.overridden ? ` (${t('sheet.styles.modified')})` : ''}
        <button type="button" className={btnCls} onClick={() => applySelected(selected)}>
                  ? actions.duplicate(
                      wb,
                      selected,
                      newName.trim() || (name && name !== selected ? name : undefined),
                    )
                  : newName.trim() && props.upsert
                    ? props
                        .upsert(wb, { name: newName.trim(), sourceName: selected })
                        .then((result) => ({ ...result, name: newName.trim() }))
                    : props
                        .duplicateCellStyle(wb, selected)
                        .then((result) => ({ ...result, name: '' })),
                if (result.name) setName(result.name);
                ? actions.remove(wb, selected || name)
                : props.deleteStyle
                  ? props.deleteStyle(wb, selected)
                  : props.deleteCellStyle(wb, selected),
            const styleName = newName.trim() || name || selected;
                ? actions.fromSelection(wb, range, styleName, { locked, hidden })
                : props.fromSelection
                  ? props.fromSelection(wb, range, styleName)
                  : props.upsertCellStyle(wb, styleName, range),
                ? actions.upsert(wb, name || selected, formFormat(), { locked, hidden })
                : props.upsert
                  ? props.upsert(wb, {
                      name: name || selected,
                      format: {
                        ...(selectedStyle?.patch ?? {}),
                        ...formFormat(),
                      },
                    })
                  : props.modifyCellStyle(wb, selected, { fontColor, fillColor, bold }),
            run((wb) => props.modifyCellStyle(wb, selected, { fontColor, fillColor, bold }))
                ? actions.fromSelection(wb, range, name || selected, { locked, hidden })
                : props.fromSelection
                  ? props.fromSelection(wb, range, name || selected)
                  : props.upsertCellStyle(wb, name || selected, range),
          {mergeSourceList.map((source) => (
            if (!sourceId) return;
            if (actions && loadSaved) {
              void loadSaved(Number(sourceId)).then((sourceWorkbook) =>
                run(
                  (wb) => actions.merge(wb, sourceWorkbook, onConflict),
                  (result) => {
                    setMergeResult(
                      t('sheet.styles.mergeResult', {
                        added: result.added.length,
                        skipped: result.skipped.length,
                        overwritten: result.overwritten.length,
                        renamed: result.renamed.length,
                      }),
                    );
                  },
                ),
              );
            } else {
                (wb) =>
                  props.mergeFrom
                    ? props.mergeFrom(wb, Number(sourceId), onConflict)
                    : props.mergeFromWorkbook(wb, Number(sourceId), onConflict),
                  const count = (action: string) =>
                    result.outcomes.filter((outcome) => outcome.action === action).length;
                      added: count('added'),
                      skipped: count('skipped'),
                      overwritten: count('overwritten'),
                      renamed: count('renamed'),
              );
            }
