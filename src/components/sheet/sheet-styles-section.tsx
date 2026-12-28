import { type CSSProperties, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import {
  builtinCellStyles,
  listCellStyles,
  type SheetCellStyle,
} from '@/lib/sheet-cell-styles';
import type { SheetFormatPatch } from '@/lib/sheet-format';
import type { SheetWorkbook } from '@/lib/sheet-model';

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

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  actions: SheetStylesActions;
  savedWorkbooks: { id: number; name: string }[];
  loadSaved: (id: number) => Promise<SheetWorkbook>;
}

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
  };
}

/**
 * Home Styles cell-style gallery for the Sheet sidebar (slice 15).
 * Style operations run server-side; this renders the gallery and
 * controls, deriving the displayed list from the current workbook.
 */
export function SheetStylesSection({ snapshot, apply, actions, savedWorkbooks, loadSaved }: Props) {
  const { t } = useTranslation();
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
  };
  const run = (
    action: (workbook: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>,
    after?: (result: { workbook: SheetWorkbook }) => void,
  ) => {
    const workbook = snapshot();
    if (!workbook) return;
    void (async () => {
      try {
        const result = await action(workbook);
        apply(result.workbook);
        setStyles(listCellStyles(result.workbook));
        after?.(result);
        toast.add({ type: 'success', title: t('sheet.styles.done') });
      } catch (error) {
        toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
      }
    })();
  };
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
  };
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
  };

  const categories = [...new Set(styles.map((s) => s.category ?? 'Custom'))];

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
        <button type="button" className={btnCls} onClick={refresh}>
          {t('sheet.styles.refresh')}
        </button>
      </div>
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
              ))}
          </div>
        </div>
      ))}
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
          onClick={() => run((wb) => actions.upsert(wb, name, formFormat(), { locked, hidden }))}
        >
          {t('sheet.styles.save')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => actions.fromSelection(wb, range, name, { locked, hidden }))}
        >
          {t('sheet.styles.fromSelection')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            run(
              (wb) => actions.duplicate(wb, selected, name && name !== selected ? name : undefined),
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
          onClick={() => run((wb) => actions.remove(wb, selected || name))}
        >
          {t('sheet.styles.delete')}
        </button>
      </div>
      <p className={headCls}>{t('sheet.styles.mergeTitle')}</p>
      <div className="flex gap-1.5">
        <select
          className={inputCls}
          value={mergeSourceId}
          onChange={(e) => setMergeSourceId(e.target.value)}
          aria-label={t('sheet.styles.mergeSource')}
        >
          <option value="">{t('sheet.styles.mergeSource')}</option>
          {savedWorkbooks.map((saved) => (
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
        >
          {t('sheet.styles.merge')}
        </button>
      </div>
      {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
    </div>
  );
}
