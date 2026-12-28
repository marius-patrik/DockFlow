import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { builtinCellStyles, listCellStyles } from '@/lib/sheet-cell-styles';
import type { SheetFormatPatch } from '@/lib/sheet-format';
import type { SheetCellStyle, SheetWorkbook } from '@/lib/sheet-model';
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
const CATEGORIES = [
  'goodBadNeutral',
  'dataModel',
  'titlesHeadings',
  'themed',
  'numberFormat',
  'custom',
] as const;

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

type CatalogueStyle = SheetCellStyle & { assigned: number };
type GalleryStyle = CellStyleEntry & { assigned?: number };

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
  /** Server catalogue (named-style engine) with assignment counts. */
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
  mergeFrom?: (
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
}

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
      });
    }
  }
}

function previewStyle(style: GalleryStyle): CSSProperties {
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
 * gallery with live previews, density and assignment counts, custom
 * style lifecycle and editor, merge-from-workbook (pasted JSON or a
 * saved workbook), Format-as-Table gallery + options. Style
 * operations run server-side; this renders the gallery and sends
 * commands, deriving the displayed list from the current workbook.
 */
export function SheetStylesSection(props: Props) {
  const { t } = useTranslation();
  const { actions, savedWorkbooks, loadSaved, catalogue } = props;
  const [range, setRange] = useState('A1:B4');
  const [selected, setSelected] = useState('Good');
  const [newName, setNewName] = useState('');
  const [mergeJson, setMergeJson] = useState('');
  const [tableStyleId, setTableStyleId] = useState('medium-2');
  const [customName, setCustomName] = useState('');
  // Editor form (slice 15), populated from the selected gallery style.
  const [name, setName] = useState('');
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
  const [density, setDensity] = useState<'compact' | 'comfortable'>(() =>
    localStorage.getItem(DENSITY_KEY) === 'comfortable' ? 'comfortable' : 'compact',
  );
  const [catalogueStyles, setCatalogueStyles] = useState<CatalogueStyle[]>([]);
  // Catalogue re-read after each mutation so custom styles appear.
  const [refresh, setRefresh] = useState(0);
  const workbook = useMemo(() => {
    void refresh;
    return props.peek();
  }, [props, refresh]);
  const cellStyles = useMemo(
    () => mergedCellStyles(workbook, catalogueStyles),
    [workbook, catalogueStyles],
  );
  const categories = useMemo(() => [...new Set(cellStyles.map((s) => s.category))], [cellStyles]);
  const customTableStyles = workbook?.tableStyles ?? [];
  const selectedStyle = cellStyles.find((style) => style.name === selected);
  const swatchPadding = density === 'comfortable' ? 'px-2 py-2' : 'px-1.5 py-1';

  const refreshCatalogue = useCallback(
    (wb: SheetWorkbook | null) => {
      if (!catalogue) return;
      void catalogue(wb)
        .then((result) => setCatalogueStyles(result.styles))
        .catch(() => setCatalogueStyles([]));
    },
    [catalogue],
  );

  // Initial catalogue load only; later loads follow each operation.
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only load
  useEffect(() => {
    refreshCatalogue(props.peek());
  }, []);

  const run = <T extends { workbook: SheetWorkbook }>(
    action: (wb: SheetWorkbook) => Promise<T>,
    after?: (result: T) => void,
    doneKey = 'sheet.styles.done',
  ) => {
    const wb = props.snapshot();
    if (!wb) return;
    void (async () => {
      try {
        const result = await action(wb);
        props.apply(result.workbook);
        setRefresh((n) => n + 1);
        refreshCatalogue(result.workbook);
        after?.(result);
        toast.add({ type: 'success', title: t(doneKey) });
      } catch (error) {
        toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
      }
    })();
  };

  const select = (style: GalleryStyle) => {
    setSelected(style.name);
    setName(style.name);
    setFillColor(style.patch.fillColor ?? '');
    setFontColor(style.patch.fontColor ?? '');
    setFontSize(style.patch.fontSize ? String(style.patch.fontSize) : '');
    setNumberFormat(style.patch.numberFormat ?? '');
    setBold(Boolean(style.patch.bold));
    setLocked(style.protection?.locked !== false);
    setHidden(Boolean(style.protection?.hidden));
  };

  const formFormat = (): SheetFormatPatch => ({
    ...(selectedStyle && name === selected ? selectedStyle.patch : {}),
    bold,
    ...(fillColor ? { fillColor } : {}),
    ...(fontColor ? { fontColor } : {}),
    ...(fontSize ? { fontSize: Number(fontSize) || 11 } : {}),
    ...(numberFormat ? { numberFormat } : {}),
  });

  const applySelected = (styleName: string) =>
    run((wb) =>
      actions
        ? actions.applyStyle(wb, range, styleName)
        : props.applyStyle
          ? props.applyStyle(wb, range, styleName)
          : props.applyCellStyle(wb, range, styleName),
    );

  const optionToggles: { key: keyof TableStyleOptions; label: string }[] = [
    { key: 'headerRow', label: 'headerRow' },
    { key: 'totalRow', label: 'totalRow' },
    { key: 'bandedRows', label: 'bandedRows' },
    { key: 'bandedColumns', label: 'bandedColumns' },
    { key: 'firstColumn', label: 'firstColumn' },
    { key: 'lastColumn', label: 'lastColumn' },
    { key: 'filterButtons', label: 'filterButtons' },
  ];

  const mergeSourceList = props.mergeSources.length ? props.mergeSources : (savedWorkbooks ?? []);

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
        <button
          type="button"
          className={btnCls}
          onClick={() => {
            setRefresh((n) => n + 1);
            refreshCatalogue(props.peek());
          }}
        >
          {t('sheet.styles.refresh')}
        </button>
      </div>
      <select
        className={inputCls}
        value={selected}
        onChange={(e) => {
          const style = cellStyles.find((s) => s.name === e.target.value);
          if (style) select(style);
          else setSelected(e.target.value);
        }}
        aria-label={t('sheet.styles.cellStyle')}
      >
        {categories.map((category) => (
          <optgroup
            key={category}
            label={
              (CATEGORIES as readonly string[]).includes(category)
                ? t(`sheet.styles.category.${category}`)
                : category
            }
          >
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
      {cellStyles.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">{t('sheet.styles.empty')}</p>
      ) : null}
      {categories.map((category) => {
        const group = cellStyles.filter((style) => style.category === category);
        if (!group.length) return null;
        return (
          <div key={category} className="flex flex-col gap-1">
            <p className="px-1 text-xs text-muted-foreground">
              {(CATEGORIES as readonly string[]).includes(category)
                ? t(`sheet.styles.category.${category}`)
                : category}
            </p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
              {group.map((style) => (
                <button
                  key={style.name}
                  type="button"
                  aria-pressed={selected === style.name}
                  className={`min-w-0 shrink truncate rounded-md border text-left text-xs whitespace-normal hover:bg-accent ${swatchPadding} ${
                    selected === style.name ? 'ring-2 ring-ring' : ''
                  }`}
                  style={previewStyle(style)}
                  onClick={() => {
                    select(style);
                    applySelected(style.name);
                  }}
                >
                  {style.name}
                  {style.assigned ? ` (${style.assigned})` : ''}
                  {style.overridden ? ` (${t('sheet.styles.modified')})` : ''}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btnCls} onClick={() => applySelected(selected)}>
          {t('sheet.styles.applyStyle')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            run(
              (wb) =>
                actions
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
              (result) => {
                if (result.name) setName(result.name);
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
            run((wb) =>
              actions
                ? actions.remove(wb, selected || name)
                : props.deleteStyle
                  ? props.deleteStyle(wb, selected)
                  : props.deleteCellStyle(wb, selected),
            )
          }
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
          onClick={() => {
            const styleName = newName.trim() || name || selected;
            run((wb) =>
              actions
                ? actions.fromSelection(wb, range, styleName, { locked, hidden })
                : props.fromSelection
                  ? props.fromSelection(wb, range, styleName)
                  : props.upsertCellStyle(wb, styleName, range),
            );
          }}
        >
          {t('sheet.styles.newFromSelection')}
        </button>
      </div>
      <p className={headCls}>{t('sheet.styles.editTitle')}</p>
      <input
        className={inputCls}
        value={name}
        onChange={(e) => setName(e.target.value)}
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
          <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} />
          {t('sheet.styles.locked')}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          {t('sheet.styles.hidden')}
        </label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              actions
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
            )
          }
        >
          {t('sheet.styles.save')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) => props.modifyCellStyle(wb, selected, { fontColor, fillColor, bold }))
          }
        >
          {t('sheet.styles.modify')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              actions
                ? actions.fromSelection(wb, range, name || selected, { locked, hidden })
                : props.fromSelection
                  ? props.fromSelection(wb, range, name || selected)
                  : props.upsertCellStyle(wb, name || selected, range),
            )
          }
        >
          {t('sheet.styles.fromSelection')}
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
      <p className={headCls}>{t('sheet.styles.mergeTitle')}</p>
      <div className="flex gap-1.5">
        <select
          className={inputCls}
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          aria-label={t('sheet.styles.mergeSource')}
        >
          <option value="">{t('sheet.styles.mergeSource')}</option>
          {mergeSourceList.map((source) => (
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
          onClick={() => {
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
              run(
                (wb) =>
                  props.mergeFrom
                    ? props.mergeFrom(wb, Number(sourceId), onConflict)
                    : props.mergeFromWorkbook(wb, Number(sourceId), onConflict),
                (result) => {
                  const count = (action: string) =>
                    result.outcomes.filter((outcome) => outcome.action === action).length;
                  setMergeResult(
                    t('sheet.styles.mergeResult', {
                      added: count('added'),
                      skipped: count('skipped'),
                      overwritten: count('overwritten'),
                      renamed: count('renamed'),
                    }),
                  );
                },
              );
            }
          }}
        >
          {t('sheet.styles.merge')}
        </button>
      </div>
      {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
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
        </button>
      </div>
    </div>
  );
}
