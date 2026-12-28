import { type CSSProperties, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { builtinCellStyles, listCellStyles, type SheetCellStyle } from '@/lib/sheet-cell-styles';
import type { SheetFormatPatch } from '@/lib/sheet-format';
import type { SheetWorkbook } from '@/lib/sheet-model';
import {
  BUILTIN_TABLE_STYLES,
  type CellStyleEntry,
  cellStyleCatalogue,
  type TableStyleOptions,
} from '@/lib/sheet-styles';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls = 'rounded-md border px-2 py-1 text-xs hover:bg-accent';
const DENSITY_KEY = 'dockflow-sheet-styles-density';
/** Catalogue category names (display or key form) -> sheet.styles.category.* keys. */
const CATEGORY_LABEL_KEYS: Record<string, string> = {
  'Good, Bad and Neutral': 'goodBadNeutral',
  goodBadNeutral: 'goodBadNeutral',
  'Data and Model': 'dataModel',
  dataModel: 'dataModel',
  'Titles and Headings': 'titlesHeadings',
  titlesHeadings: 'titlesHeadings',
  'Themed Cell Styles': 'themed',
  themed: 'themed',
  'Number Format': 'numberFormat',
  numberFormat: 'numberFormat',
  Custom: 'custom',
  custom: 'custom',
};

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

interface Props {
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
  /** Cell-style gallery/editor/merge actions (slice 15); when present the
   * preview gallery, style editor and merge-from-saved controls render. */
  /** Slice-15 operations; see SheetStylesActions. */
  actions?: SheetStylesActions;
  /** Saved workbooks offered as merge sources (slice 15). */
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
  /** Modify the selected style's colours/bold (named-style engine). */
  modifyCellStyle?: (
    workbook: SheetWorkbook,
    styleName: string,
    patch: { fontColor: string; fillColor: string; bold: boolean },
  ) => Promise<{ workbook: SheetWorkbook }>;
  /** Saved workbooks offered as merge sources (named-style engine). */
  mergeSources?: { id: number; name: string }[];
  mergeFromWorkbook?: (
    workbook: SheetWorkbook,
    sourceId: number,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{ workbook: SheetWorkbook; outcomes: { name: string; action: string }[] }>;
  actions?: SheetStylesActions;
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
}

function previewStyle(style: CellStyleEntry): CSSProperties {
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
 * Home Styles for the Sheet sidebar (slice 12): cell-style gallery,
 * custom style lifecycle, merge-from-workbook, Format-as-Table
 * gallery + options. All processing runs server-side. With the
 * slice-15 actions present it also renders the preview gallery,
 * style editor and merge-from-saved-workbook controls, deriving
 * the displayed list from the current workbook.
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
  const [mergeJson, setMergeJson] = useState('');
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
  const [density, setDensity] = useState<'compact' | 'comfortable'>(() =>
    localStorage.getItem(DENSITY_KEY) === 'comfortable' ? 'comfortable' : 'compact',
  );
  const workbook = useMemo(() => {
    void refresh;
    return props.peek();
  }, [props, refresh]);
  const cellStyles = useMemo(() => {
    // Catalogue reads the slice-12 `patch` shape; slice-15 definitions
    // store `format`, and deleted built-ins are tombstoned — honour
    // both so the gallery matches listCellStyles (sheet-cell-styles).
    const tombstoned = new Set(
      (workbook?.deletedBuiltInCellStyles ?? []).map((n) => n.toLowerCase()),
    );
    return cellStyleCatalogue(workbook ?? undefined)
      .styles.filter((style) => style.overridden || !tombstoned.has(style.name.toLowerCase()))
      .map((style) => {
        const stored = workbook?.cellStyles.find(
          (c) => c.name.toLowerCase() === style.name.toLowerCase(),
        );
        return stored?.format && Object.keys(stored.format).length > 0
          ? { ...style, patch: { ...style.patch, ...stored.format } }
          : style;
      });
  }, [workbook]);
  const categories = useMemo(() => [...new Set(cellStyles.map((s) => s.category))], [cellStyles]);
  const assignedCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cells of Object.values(workbook?.cellStyleAssignments ?? {}))
      for (const styleName of Object.values(cells))
        counts[styleName] = (counts[styleName] ?? 0) + 1;
    return counts;
  }, [workbook]);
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

  const run = <T extends { workbook: SheetWorkbook }>(
    action: (wb: SheetWorkbook) => Promise<T>,
    after?: (result: T) => void,
  ) => {
    const wb = props.snapshot();
    if (!wb) return;
    void (async () => {
      try {
        const result = await action(wb);
        props.apply(result.workbook);
        setRefresh((n) => n + 1);
        toast.add({ type: 'success', title: t(doneKey) });
        after?.(result);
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
  const mergeFromId = props.mergeFromWorkbook
    ? (sourceId: number) =>
        run(
          (wb) =>
            props.mergeFromWorkbook?.(wb, sourceId, onConflict) as Promise<{
              workbook: SheetWorkbook;
              outcomes: { name: string; action: string }[];
            }>,
          (result) => {
            const count = (action: string) =>
              result.outcomes.filter((o) => o.action === action).length;
            setMergeResult(
              t('sheet.styles.mergeResult', {
                defaultValue:
                  'Added {{added}}, skipped {{skipped}}, overwritten {{overwritten}}, renamed {{renamed}}',
                added: count('added'),
                skipped: count('skipped'),
                overwritten: count('overwritten'),
                renamed: count('renamed'),
              }),
            );
          },
        )
    : undefined;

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
        onChange={(e) => {
          const style = cellStyles.find((s) => s.name === e.target.value);
          if (style) select(style);
          else setStyleName(e.target.value);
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
      </select>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.applyCellStyle(wb, range, styleName))}
        >
          {t('sheet.styles.applyStyle')}
        <button type="button" className={btnCls} onClick={() => applyStyle(styleName)}>
        </button>
        <button type="button" className={btnCls} onClick={() => setRefresh((n) => n + 1)}>
          {t('sheet.styles.refresh', { defaultValue: 'Refresh gallery' })}
          onClick={() => {
            const next = density === 'compact' ? 'comfortable' : 'compact';
            setDensity(next);
            localStorage.setItem(DENSITY_KEY, next);
          }}
          {t(`sheet.styles.${density}`)}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.duplicateCellStyle(wb, styleName))}
          onClick={() =>
            run(
              (wb) =>
                actions
                  ? actions.duplicate(wb, styleName, name && name !== styleName ? name : undefined)
                  : props.duplicateCellStyle(wb, styleName),
              (result) => {
                const created = (result as { name?: string }).name;
                if (created) setName(created);
              },
            )
          }
        >
          {t('sheet.styles.duplicate')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.deleteCellStyle(wb, styleName))}
          onClick={() =>
            run((wb) =>
              actions ? actions.remove(wb, styleName) : props.deleteCellStyle(wb, styleName),
            )
          }
        >
          {t('sheet.styles.delete')}
        </button>
      </div>
      <StyleGallery
        categories={categories}
        cellStyles={cellStyles}
        styleName={styleName}
        density={density}
        assignedCounts={assignedCounts}
        onPick={(style) => {
          select(style);
          applyStyle(style.name);
        }}
      />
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
          onClick={() =>
            run((wb) =>
              actions
                ? actions.fromSelection(wb, range, newName || styleName, { locked, hidden })
                : props.upsertCellStyle(wb, newName || styleName, range),
            )
          }
        >
          {t('sheet.styles.newFromSelection')}
        </button>
      </div>
      <p className={headCls}>
        {t('sheet.styles.editTitle', { defaultValue: 'Create / modify style' })}
      </p>
      <input
        className={inputCls}
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('sheet.styles.name', { defaultValue: 'Style name' })}
        placeholder={t('sheet.styles.name', { defaultValue: 'Style name' })}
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
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.format.fillColor')}
          placeholder={t('sheet.format.fillColor')}
        />
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.format.fontColor')}
          placeholder={t('sheet.format.fontColor')}
          value={fontSize}
          onChange={(e) => setFontSize(e.target.value)}
          aria-label={t('sheet.format.fontSize')}
          placeholder={t('sheet.format.fontSize')}
      </div>
      <input
        className={inputCls}
        value={numberFormat}
        onChange={(e) => setNumberFormat(e.target.value)}
        aria-label={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
        placeholder={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
      />
      <div className="flex flex-wrap gap-2 px-1 text-xs">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} />
          {t('sheet.format.bold')}
        </label>
          <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} />
          {t('sheet.styles.locked', { defaultValue: 'Locked' })}
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          {t('sheet.styles.hidden', { defaultValue: 'Hidden' })}
      <div className="flex flex-wrap gap-1.5">
        {actions ? (
          <button
            type="button"
            className={btnCls}
            onClick={() => run((wb) => actions.upsert(wb, name, formFormat(), { locked, hidden }))}
          >
            {t('sheet.styles.save', { defaultValue: 'Save style' })}
          </button>
        ) : null}
        {props.modifyCellStyle ? (
            onClick={() =>
              run(
                (wb) =>
                  props.modifyCellStyle?.(wb, styleName, {
                    fontColor: fontColor || '#000000',
                    fillColor: fillColor || '#ffff00',
                    bold,
                  }) as Promise<{ workbook: SheetWorkbook }>,
              )
            }
            {t('sheet.styles.modify', { defaultValue: 'Modify style' })}
        <button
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
        </button>
      <MergeControls
        onConflict={onConflict}
        setOnConflict={setOnConflict}
        savedWorkbooks={props.mergeSources ?? savedWorkbooks}
        loadSaved={loadSaved}
        mergeFrom={mergeFrom}
        mergeFromId={mergeFromId}
        mergeResult={mergeResult}
      <TableStyleControls
        range={range}
        customTableStyles={customTableStyles}
        run={run}
        applyTableStyle={props.applyTableStyle}
        upsertTableStyle={props.upsertTableStyle}
        deleteTableStyle={props.deleteTableStyle}
    </div>
  );
}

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
        onClick={() => run((wb) => applyTableStyle(wb, range, tableStyleId, options))}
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
        <button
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
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => deleteTableStyle(wb, customName))}
        >
          {t('sheet.styles.deleteTableStyle')}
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
    </>

interface MergeControlsProps {
  onConflict: 'skip' | 'overwrite' | 'rename';
  setOnConflict: (value: 'skip' | 'overwrite' | 'rename') => void;
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
  mergeFrom: (source: SheetWorkbook) => void;
  mergeFromId?: (sourceId: number) => void;
  mergeResult: string;
/** Merge cell styles from a saved workbook or pasted workbook JSON. */
function MergeControls({
  onConflict,
  setOnConflict,
  savedWorkbooks,
  loadSaved,
  mergeFrom,
  mergeFromId,
  mergeResult,
}: MergeControlsProps) {
  const { t } = useTranslation();
  const [mergeJson, setMergeJson] = useState('');
  const [mergeSourceId, setMergeSourceId] = useState('');
  return (
    <>
      <p className={headCls}>
        {t('sheet.styles.mergeTitle', { defaultValue: 'Merge styles from workbook' })}
      </p>
      <select
        className={inputCls}
        value={onConflict}
        onChange={(e) => setOnConflict(e.target.value as 'skip' | 'overwrite' | 'rename')}
        aria-label={t('sheet.styles.onConflict', { defaultValue: 'On name conflict' })}
      >
        <option value="skip">{t('sheet.styles.conflictSkip', { defaultValue: 'Skip' })}</option>
        <option value="overwrite">
          {t('sheet.styles.conflictOverwrite', { defaultValue: 'Overwrite' })}
        </option>
        <option value="rename">
          {t('sheet.styles.conflictRename', { defaultValue: 'Rename' })}
      </select>
      {savedWorkbooks && (loadSaved || mergeFromId) ? (
        <div className="flex gap-1.5">
          <select
            value={mergeSourceId}
            onChange={(e) => setMergeSourceId(e.target.value)}
            aria-label={t('sheet.styles.mergeSource', { defaultValue: 'Source workbook' })}
          >
            <option value="">
              {t('sheet.styles.mergeSource', { defaultValue: 'Source workbook' })}
            </option>
            {savedWorkbooks.map((saved) => (
              <option key={saved.id} value={saved.id}>
                {saved.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              if (!mergeSourceId) return;
              if (mergeFromId) {
                mergeFromId(Number(mergeSourceId));
                return;
              void loadSaved?.(Number(mergeSourceId))
                .then((sourceWorkbook) => mergeFrom(sourceWorkbook))
                .catch((error: unknown) =>
                  toast.add({
                    type: 'error',
                    title: error instanceof Error ? error.message : 'Failed',
                  }),
                );
            }}
            {t('sheet.styles.merge', { defaultValue: 'Merge' })}
          </button>
        </div>
      <textarea
        value={mergeJson}
        onChange={(e) => setMergeJson(e.target.value)}
        aria-label={t('sheet.styles.mergeJson')}
        placeholder={t('sheet.styles.mergeJson')}
        rows={2}
      />
      <button
        type="button"
        className={btnCls}
        onClick={() => {
          try {
            mergeFrom(JSON.parse(mergeJson) as SheetWorkbook);
          } catch (error) {
            toast.add({
              type: 'error',
              title: error instanceof Error ? error.message : 'Failed',
            });
          }
        }}
        {t('sheet.styles.mergeStyles')}
      </button>
      {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
interface StyleGalleryProps {
  categories: string[];
  cellStyles: CellStyleEntry[];
  styleName: string;
  density: 'compact' | 'comfortable';
  assignedCounts: Record<string, number>;
  onPick: (style: CellStyleEntry) => void;
/** Preview gallery: clicking a style selects it and applies it to the range. */
function StyleGallery({
  categories,
  cellStyles,
  styleName,
  density,
  assignedCounts,
  onPick,
}: StyleGalleryProps) {
  const swatchPadding = density === 'comfortable' ? 'px-2 py-2' : 'px-1.5 py-1';
      {cellStyles.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          {t('sheet.styles.empty', {
            defaultValue:
              'Refresh to load the style gallery. Click a style to apply it to the range.',
          })}
        </p>
      {categories.map((category) => (
        <div key={category} className="flex flex-col gap-1">
          <p className="px-1 text-[11px] text-muted-foreground">
            {t(`sheet.styles.category.${CATEGORY_LABEL_KEYS[category] ?? category}`, {
              defaultValue: category,
            })}
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
            {cellStyles
              .filter((style) => style.category === category)
              .map((style) => (
                <button
                  key={style.name}
                  type="button"
                  className={`min-w-0 shrink truncate rounded-md border ${swatchPadding} text-xs whitespace-normal hover:bg-accent ${
                    styleName === style.name ? 'ring-1 ring-ring' : ''
                  }`}
                  style={previewStyle(style)}
                  onClick={() => onPick(style)}
                >
                  {style.name}
                  {assignedCounts[style.name] ? ` (${assignedCounts[style.name]})` : ''}
                </button>
              ))}
      ))}
