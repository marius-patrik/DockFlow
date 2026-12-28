import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import type { SheetCellStyle, SheetWorkbook } from '@/lib/sheet-model';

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
          onClick={() => newName.trim() && run((wb) => fromSelection(wb, range, newName.trim()))}
        >
          {t('sheet.styles.newFromSelection')}
        </button>
        <button
          type="button"
          className={btnCls}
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
          onClick={() => run((wb) => deleteStyle(wb, selected))}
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
              upsert(wb, {
                name: selected,
                format: { ...selectedStyle.format, fontColor, fillColor, bold },
              }),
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
          onClick={() => sourceId && run((wb) => mergeFrom(wb, Number(sourceId), onConflict))}
        >
          {t('sheet.styles.merge')}
        </button>
      </div>
    </div>
  );
}
