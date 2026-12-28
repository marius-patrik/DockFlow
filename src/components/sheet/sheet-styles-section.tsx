import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import type { SheetFormatPatch } from '@/lib/sheet-format';
import type { SheetCellStyle, SheetWorkbook } from '@/lib/sheet-model';
import { type CSSProperties, useMemo, useState } from 'react';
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
 * Richer named-style operations (slice 15). Optional: when supplied they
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
const CATEGORIES = [
  'goodBadNeutral',
  'dataModel',
  'titlesHeadings',
  'themed',
  'numberFormat',
  'custom',
] as const;

type CatalogueStyle = SheetCellStyle & { assigned: number };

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
  /**
   * Named-style gallery operations (docs/plans/sheet-cell-styles.md):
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
    options: {
      name: string;
      format?: SheetCellStyle['format'];
      sourceName?: string;
    },
  deleteStyle?: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  fromSelection?: (
    name: string,
  mergeSources?: { id: number; name: string }[];
  mergeFrom?: (
    sourceId: number,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{ workbook: SheetWorkbook; outcomes: { name: string; action: string }[] }>;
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
  /** Slice-15 operations; see SheetStylesActions. */
  actions?: SheetStylesActions;
  /** Saved workbooks offered as merge sources (slice 15). */
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
}

type GalleryStyle = CellStyleEntry & { assigned: number };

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
    borderBottom:
      preset === 'bottom' || preset === 'doubleBottom' ? `2px solid ${borderColor}` : undefined,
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
 * Format-as-Table gallery + options. All processing runs server-side;
 * this renders the gallery and sends commands. Preview swatches are
 * display formatting of catalogue data only.
 */
/** Gallery entries: catalogue + stored format overrides, tombstones
 * filtered, assignment counts attached. Re-reads on refresh. */
function useGalleryStyles(peek: Props['peek'], refresh: number) {
  const workbook = useMemo(() => {
    void refresh;
    return peek();
  }, [peek, refresh]);
  const cellStyles = useMemo<GalleryStyle[]>(() => {
    // Catalogue reads the slice-12 `patch` shape; slice-15 definitions
    // store `format`, and deleted built-ins are tombstoned — honour
    // both so the gallery matches listCellStyles (sheet-cell-styles).
    const tombstoned = new Set(
      (workbook?.deletedBuiltInCellStyles ?? []).map((n) => n.toLowerCase()),
    );
    const assigned = new Map<string, number>();
    for (const cells of Object.values(workbook?.cellStyleAssignments ?? {})) {
      for (const style of Object.values(cells)) {
        assigned.set(style.toLowerCase(), (assigned.get(style.toLowerCase()) ?? 0) + 1);
      }
    }
    return cellStyleCatalogue(workbook ?? undefined)
      .styles.filter((style) => style.overridden || !tombstoned.has(style.name.toLowerCase()))
      .map((style) => {
        const stored = workbook?.cellStyles.find(
          (c) => c.name.toLowerCase() === style.name.toLowerCase(),
        );
        const merged =
          stored?.format && Object.keys(stored.format).length > 0
            ? { ...style, patch: { ...style.patch, ...stored.format } }
            : style;
        return { ...merged, assigned: assigned.get(style.name.toLowerCase()) ?? 0 };
      });
  }, [workbook]);
  const categories = useMemo(() => [...new Set(cellStyles.map((s) => s.category))], [cellStyles]);
  return { workbook, cellStyles, categories };
}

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
  const [fillColor, setFillColor] = useState('#ffff00');
  const [fontColor, setFontColor] = useState('#000000');
  const [fontSize, setFontSize] = useState('');
  const [numberFormat, setNumberFormat] = useState('');
  const [bold, setBold] = useState(false);
  const [locked, setLocked] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [onConflict, setOnConflict] = useState<'skip' | 'overwrite' | 'rename'>('skip');
  const [mergeResult, setMergeResult] = useState('');
  // Catalogue re-read after each mutation so custom styles appear.
  const [refresh, setRefresh] = useState(0);
  const { workbook, cellStyles, categories } = useGalleryStyles(props.peek, refresh);
  const customTableStyles = workbook?.tableStyles ?? [];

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
        after?.(result);
        toast.add({ type: 'success', title: t('sheet.styles.done') });
      } catch (error) {
        toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
      }
    })();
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
      },
    );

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
        <button type="button" className={btnCls} onClick={() => applyStyle(styleName)}>
          {t('sheet.styles.applyStyle')}
        <button type="button" className={btnCls} onClick={() => applyStyle(styleName)}>
        </button>
        <button type="button" className={btnCls} onClick={() => setRefresh((n) => n + 1)}>
          {t('sheet.styles.refresh', { defaultValue: 'Refresh gallery' })}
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
          {t(`sheet.styles.${density}`)}
        </button>
        <button type="button" className={btnCls} onClick={() => setRefresh((n) => n + 1)}>
          {t('sheet.styles.refresh', { defaultValue: 'Refresh gallery' })}
        >
          {t(`sheet.styles.${density}`, { defaultValue: density })}
      </div>
      <StyleSelect
        categories={categories}
        cellStyles={cellStyles}
        styleName={styleName}
        onPick={(style) => (style ? select(style) : undefined)}
        onChangeName={setStyleName}
      />
      <StyleGallery
        density={density}
        onPick={(style) => {
          select(style);
          applyStyle(style.name);
        }}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btnCls} onClick={() => applyStyle(styleName)}>
          {t('sheet.styles.applyStyle')}
        </button>
        <button
          type="button"
          className={btnCls}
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
            run((wb) =>
              actions
                ? actions.duplicate(wb, styleName, name && name !== styleName ? name : undefined)
                : props.duplicateCellStyle(wb, styleName),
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
      <StyleEditor
        name={name}
        setName={setName}
        fontColor={fontColor}
        setFontColor={setFontColor}
        fillColor={fillColor}
        setFillColor={setFillColor}
        fontSize={fontSize}
        setFontSize={setFontSize}
        numberFormat={numberFormat}
        setNumberFormat={setNumberFormat}
        bold={bold}
        setBold={setBold}
        locked={locked}
        setLocked={setLocked}
        hidden={hidden}
        setHidden={setHidden}
        onSave={() =>
          actions
            ? run((wb) => actions.upsert(wb, name, formFormat(), { locked, hidden }))
            : run((wb) => props.modifyCellStyle(wb, styleName, { fontColor, fillColor, bold }))
        }
        saveLabel={
            ? t('sheet.styles.save', { defaultValue: 'Save style' })
            : t('sheet.styles.modify', { defaultValue: 'Modify' })
        onFromSelection={() =>
          run((wb) =>
            actions
              ? actions.fromSelection(wb, range, name, { locked, hidden })
              : props.upsertCellStyle(wb, name || styleName, range),
          )
      />
      <MergeControls
        mergeJson={mergeJson}
        setMergeJson={setMergeJson}
        sourceId={sourceId}
        setSourceId={setSourceId}
        onConflict={onConflict}
        setOnConflict={setOnConflict}
        mergeSources={props.mergeSources}
        mergeFromWorkbook={props.mergeFromWorkbook}
        savedWorkbooks={savedWorkbooks}
        loadSaved={loadSaved}
        mergeFrom={mergeFrom}
        mergeResult={mergeResult}
        run={run}
      <TableStyleControls
        range={range}
        customTableStyles={customTableStyles}
        applyTableStyle={props.applyTableStyle}
        upsertTableStyle={props.upsertTableStyle}
        deleteTableStyle={props.deleteTableStyle}
    </div>
  );
}

interface StyleSelectProps {
  categories: string[];
  cellStyles: GalleryStyle[];
  styleName: string;
  onPick: (style: GalleryStyle | undefined) => void;
  onChangeName: (name: string) => void;
/** Grouped style dropdown with modified markers (slice 12). */
function StyleSelect({
  categories,
  cellStyles,
  styleName,
  onPick,
  onChangeName,
}: StyleSelectProps) {
  const { t } = useTranslation();
  return (
    <select
      className={inputCls}
      value={styleName}
      onChange={(e) => {
        const style = cellStyles.find((s) => s.name === e.target.value);
        if (style) onPick(style);
        else onChangeName(e.target.value);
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
interface StyleEditorProps {
  name: string;
  setName: (value: string) => void;
  fontColor: string;
  setFontColor: (value: string) => void;
  fillColor: string;
  setFillColor: (value: string) => void;
  fontSize: string;
  setFontSize: (value: string) => void;
  numberFormat: string;
  setNumberFormat: (value: string) => void;
  bold: boolean;
  setBold: (value: boolean) => void;
  locked: boolean;
  setLocked: (value: boolean) => void;
  hidden: boolean;
  setHidden: (value: boolean) => void;
  onSave: () => void;
  saveLabel: string;
  onFromSelection: () => void;
/** Create/modify editor: colours, size, number format, protection. */
function StyleEditor({
  name,
  setName,
  fontColor,
  setFontColor,
  fillColor,
  setFillColor,
  fontSize,
  setFontSize,
  numberFormat,
  setNumberFormat,
  bold,
  setBold,
  locked,
  setLocked,
  hidden,
  setHidden,
  onSave,
  saveLabel,
  onFromSelection,
}: StyleEditorProps) {
    <>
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
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.format.fillColor')}
          placeholder={t('sheet.format.fillColor')}
        />
        <input
          className={inputCls}
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.format.fontColor')}
          placeholder={t('sheet.format.fontColor')}
        />
        <input
          className={inputCls}
          value={fontSize}
          onChange={(e) => setFontSize(e.target.value)}
          aria-label={t('sheet.format.fontSize')}
          placeholder={t('sheet.format.fontSize')}
        />
      </div>
      <input
        className={inputCls}
        value={numberFormat}
        onChange={(e) => setNumberFormat(e.target.value)}
        aria-label={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
        placeholder={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
      />
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={fontSize}
          onChange={(e) => setFontSize(e.target.value)}
          aria-label={t('sheet.format.fontSize')}
          placeholder={t('sheet.format.fontSize')}
        />
          value={numberFormat}
          onChange={(e) => setNumberFormat(e.target.value)}
          aria-label={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
          placeholder={t('sheet.styles.numberFormat', { defaultValue: 'Number format pattern' })}
      </div>
      <div className="flex flex-wrap gap-2 px-1 text-xs">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} />
          {t('sheet.format.bold')}
        </label>
          <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} />
          {t('sheet.styles.locked', { defaultValue: 'Locked' })}
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          {t('sheet.styles.hidden', { defaultValue: 'Hidden' })}
        <label className="flex items-center gap-1">
        </label>
      </div>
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
        <button type="button" className={btnCls} onClick={onSave}>
          {saveLabel}
        </button>
        <button type="button" className={btnCls} onClick={onFromSelection}>
    </>
  );
}

interface StyleGalleryProps {
  categories: string[];
  cellStyles: GalleryStyle[];
  styleName: string;
  density: 'compact' | 'comfortable';
  onPick: (style: GalleryStyle) => void;
/** Preview gallery: clicking a style selects it and applies it to the range. */
function StyleGallery({ categories, cellStyles, styleName, density, onPick }: StyleGalleryProps) {
  const { t } = useTranslation();
  const swatchPadding = density === 'comfortable' ? 'px-2 py-2' : 'px-1.5 py-1';
  return (
    <>
      {cellStyles.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          {t('sheet.styles.empty', {
            defaultValue:
              'Refresh to load the style gallery. Click a style to apply it to the range.',
          })}
        </p>
      ) : null}
      {categories.map((category) => {
        const group = cellStyles.filter((style) => style.category === category);
        if (!group.length) return null;
        return (
          <div key={category} className="flex flex-col gap-1">
            <p className="px-1 text-[11px] text-muted-foreground">{category}</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
              {group.map((style) => (
                <button
                  key={style.name}
                  type="button"
                  aria-pressed={styleName === style.name}
                  className={`min-w-0 shrink truncate rounded-md border text-left text-xs whitespace-normal hover:bg-accent ${swatchPadding} ${
                    styleName === style.name ? 'ring-2 ring-ring' : ''
                  }`}
                  style={previewStyle(style)}
                  onClick={() => onPick(style)}
                >
                  {style.name}
                  {style.assigned > 0 ? ` (${style.assigned})` : ''}
                </button>
              ))}
            </div>
          </div>
        );
      })}
interface MergeControlsProps {
  mergeJson: string;
  setMergeJson: (value: string) => void;
  sourceId: string;
  setSourceId: (value: string) => void;
  onConflict: 'skip' | 'overwrite' | 'rename';
  setOnConflict: (value: 'skip' | 'overwrite' | 'rename') => void;
  mergeSources: Props['mergeSources'];
  mergeFromWorkbook: Props['mergeFromWorkbook'];
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
  mergeFrom: (source: SheetWorkbook) => void;
  mergeResult: string;
  run: <T extends { workbook: SheetWorkbook }>(
    action: (wb: SheetWorkbook) => Promise<T>,
    after?: (result: T) => void,
  ) => void;
/** Merge cell styles from a saved workbook or pasted workbook JSON. */
function MergeControls({
  mergeJson,
  setMergeJson,
  sourceId,
  setSourceId,
  onConflict,
  setOnConflict,
  mergeSources,
  mergeFromWorkbook,
  savedWorkbooks,
  loadSaved,
  mergeFrom,
  mergeResult,
  run,
}: MergeControlsProps) {
  const sources = savedWorkbooks ?? mergeSources;
      <p className={headCls}>
        {t('sheet.styles.mergeTitle', { defaultValue: 'Merge styles from workbook' })}
      </p>
      <div className="flex gap-1.5">
        <select
          className={inputCls}
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          aria-label={t('sheet.styles.mergeSource', { defaultValue: 'Source workbook' })}
          <option value="">
            {t('sheet.styles.mergeSource', { defaultValue: 'Source workbook' })}
          </option>
          {sources.map((source) => (
            <option key={source.id} value={source.id}>
              {source.name}
            </option>
          ))}
        </select>
          value={onConflict}
          onChange={(e) => setOnConflict(e.target.value as 'skip' | 'overwrite' | 'rename')}
          aria-label={t('sheet.styles.onConflict', { defaultValue: 'On name conflict' })}
          <option value="skip">{t('sheet.styles.conflictSkip', { defaultValue: 'Skip' })}</option>
          <option value="overwrite">
            {t('sheet.styles.conflictOverwrite', { defaultValue: 'Overwrite' })}
          <option value="rename">
            {t('sheet.styles.conflictRename', { defaultValue: 'Rename' })}
          onClick={() => {
            if (!sourceId) return;
            if (savedWorkbooks && loadSaved) {
              void loadSaved(Number(sourceId))
                .then((sourceWorkbook) => mergeFrom(sourceWorkbook))
                .catch((error: unknown) =>
                  toast.add({
                    type: 'error',
                    title: error instanceof Error ? error.message : 'Failed',
                  }),
                );
            } else {
              run((wb) => mergeFromWorkbook(wb, Number(sourceId), onConflict));
          }}
          {t('sheet.styles.merge', { defaultValue: 'Merge' })}
        </button>
      <MergeControls
        onConflict={onConflict}
        setOnConflict={setOnConflict}
        savedWorkbooks={props.mergeSources ?? savedWorkbooks}
        loadSaved={loadSaved}
        mergeFrom={mergeFrom}
        mergeFromId={mergeFromId}
        mergeResult={mergeResult}
      </div>
        savedWorkbooks={savedWorkbooks}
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
}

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
      >
        {t('sheet.styles.mergeStyles')}
      </button>
      {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
    </>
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
}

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
    </>
  );
}

interface MergeControlsProps {
  onConflict: 'skip' | 'overwrite' | 'rename';
  setOnConflict: (value: 'skip' | 'overwrite' | 'rename') => void;
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
  mergeFrom: (source: SheetWorkbook) => void;
  mergeResult: string;
}

/** Merge cell styles from a saved workbook or pasted workbook JSON. */
function MergeControls({
  onConflict,
  setOnConflict,
  savedWorkbooks,
  loadSaved,
  mergeFrom,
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
        </option>
      </select>
      {savedWorkbooks && loadSaved ? (
        <div className="flex gap-1.5">
          <select
            className={inputCls}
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
              void loadSaved(Number(mergeSourceId))
                .then((sourceWorkbook) => mergeFrom(sourceWorkbook))
                .catch((error: unknown) =>
                  toast.add({
                    type: 'error',
                    title: error instanceof Error ? error.message : 'Failed',
                  }),
                );
            }}
          >
            {t('sheet.styles.merge', { defaultValue: 'Merge' })}
          </button>
        </div>
      ) : null}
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
      >
        {t('sheet.styles.mergeStyles')}
      </button>
      {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
    </>
  );
}

interface StyleGalleryProps {
  categories: string[];
  cellStyles: CellStyleEntry[];
  styleName: string;
  onPick: (style: CellStyleEntry) => void;
}

/** Preview gallery: clicking a style selects it and applies it to the range. */
function StyleGallery({ categories, cellStyles, styleName, onPick }: StyleGalleryProps) {
  const { t } = useTranslation();
  return (
    <>
      {cellStyles.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          {t('sheet.styles.empty', {
            defaultValue:
              'Refresh to load the style gallery. Click a style to apply it to the range.',
          })}
        </p>
      ) : null}
      {categories.map((category) => (
        <div key={category} className="flex flex-col gap-1">
          <p className="px-1 text-[11px] text-muted-foreground">{category}</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
            {cellStyles
              .filter((style) => style.category === category)
              .map((style) => (
                <button
                  key={style.name}
                  type="button"
                  className={`min-w-0 shrink truncate rounded-md border px-1.5 py-1 text-xs whitespace-normal hover:bg-accent ${
                    styleName === style.name ? 'ring-1 ring-ring' : ''
                  }`}
                  style={previewStyle(style)}
                  onClick={() => onPick(style)}
                >
                  {style.name}
                </button>
              ))}
          </div>
        </div>
      ))}
    </>
  );
}

/**
 * Home Styles cell-style gallery for the Sheet sidebar
 * (docs/plans/sheet-cell-styles.md). All style processing runs
 * server-side; this renders the gallery and sends commands. Preview
 * swatches are display formatting of catalogue data only.
 */
function NamedStyleGallery({
  snapshot,
  apply,
  catalogue,
  applyStyle,
  upsert,
  deleteStyle,
  fromSelection,
  mergeSources = [],
  mergeFrom,
  modifyCellStyle,
  mergeFromWorkbook,
}: Props & { catalogue: NonNullable<Props['catalogue']> }) {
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

  const selectedStyle = styles.find((style) => style.name === selected);
  const swatchPadding = density === 'comfortable' ? 'px-2 py-2' : 'px-1.5 py-1';

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.styles.title')}</p>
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
                    run(
                      (wb) =>
                        applyStyle?.(wb, range, style.name) ?? Promise.resolve({ workbook: wb }),
                    );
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
          onClick={() =>
            newName.trim() &&
            run(
              (wb) =>
                fromSelection?.(wb, range, newName.trim()) ?? Promise.resolve({ workbook: wb }),
            )
          }
        >
          {t('sheet.styles.newFromSelection')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            newName.trim() &&
            run(
              (wb) =>
                upsert?.(wb, { name: newName.trim(), sourceName: selected }) ??
                Promise.resolve({ workbook: wb }),
            )
          }
        >
          {t('sheet.styles.duplicate')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) => deleteStyle?.(wb, selected) ?? Promise.resolve({ workbook: wb }))
          }
        >
          {t('sheet.styles.delete')}
        </button>
      </div>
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
            selectedStyle &&
            run((wb) =>
              modifyCellStyle
                ? modifyCellStyle(wb, selected, { fontColor, fillColor, bold })
                : (upsert?.(wb, {
                    name: selected,
                    format: { ...selectedStyle.format, fontColor, fillColor, bold },
                  }) ?? Promise.resolve({ workbook: wb })),
            )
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
          onClick={() =>
            sourceId &&
            run(
              (wb) =>
                (mergeFrom ?? mergeFromWorkbook)?.(wb, Number(sourceId), onConflict) ??
                Promise.resolve({ workbook: wb }),
            )
          }
        >
          {t('sheet.styles.merge')}
        </button>
      </div>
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
