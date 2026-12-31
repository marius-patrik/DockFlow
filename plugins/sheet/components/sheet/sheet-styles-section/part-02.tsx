/** Part 2 of 2 — split from ../sheet-styles-section.tsx; entry re-exports all parts. */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetWorkbook } from '../../../functions/sheet-model';
import type { CellStyleEntry } from '../../../functions/sheet-styles';
import type { CatalogueStyle, Props } from './part-01';
import { btnCls, CATEGORIES, DENSITY_KEY, headCls, inputCls, previewStyle } from './part-01';

export interface MergeControlsProps {
  onConflict: 'skip' | 'overwrite' | 'rename';
  setOnConflict: (value: 'skip' | 'overwrite' | 'rename') => void;
  savedWorkbooks?: { id: number; name: string }[] | undefined;
  loadSaved?: ((id: number) => Promise<SheetWorkbook>) | undefined;
  mergeFrom: (source: SheetWorkbook) => void;
  mergeResult: string;
}

/** Merge cell styles from a saved workbook or pasted workbook JSON. */
export function MergeControls({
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
      <ChoiceSelect
        className={inputCls}
        value={onConflict}
        onValueChange={(e) => setOnConflict(e as 'skip' | 'overwrite' | 'rename')}
        aria-label={t('sheet.styles.onConflict', { defaultValue: 'On name conflict' })}
      >
        <option value="skip">{t('sheet.styles.conflictSkip', { defaultValue: 'Skip' })}</option>
        <option value="overwrite">
          {t('sheet.styles.conflictOverwrite', { defaultValue: 'Overwrite' })}
        </option>
        <option value="rename">
          {t('sheet.styles.conflictRename', { defaultValue: 'Rename' })}
        </option>
      </ChoiceSelect>
      {savedWorkbooks && loadSaved ? (
        <div className="flex gap-1.5">
          <ChoiceSelect
            className={inputCls}
            value={mergeSourceId}
            onValueChange={(e) => setMergeSourceId(e)}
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
          </ChoiceSelect>
          <Button
            variant="ghost"
            size="default"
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
          </Button>
        </div>
      ) : null}
      <Textarea
        className={inputCls}
        value={mergeJson}
        onChange={(e) => setMergeJson(e.target.value)}
        aria-label={t('sheet.styles.mergeJson')}
        placeholder={t('sheet.styles.mergeJson')}
        rows={2}
      />
      <Button
        variant="ghost"
        size="default"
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
      </Button>
      {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
    </>
  );
}

export interface StyleGalleryProps {
  categories: string[];
  cellStyles: CellStyleEntry[];
  styleName: string;
  onPick: (style: CellStyleEntry) => void;
}

/** Preview gallery: clicking a style selects it and applies it to the range. */
export function StyleGallery({ categories, cellStyles, styleName, onPick }: StyleGalleryProps) {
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
          <p className="px-1 text-caption text-muted-foreground">{category}</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
            {cellStyles
              .filter((style) => style.category === category)
              .map((style) => (
                <Button
                  variant="ghost"
                  size="sm"
                  key={style.name}
                  type="button"
                  className={`min-w-0 shrink truncate rounded-md border px-1.5 py-1 text-xs whitespace-normal hover:bg-accent ${
                    styleName === style.name ? 'ring-(length:--border-width) ring-ring' : ''
                  }`}
                  style={previewStyle(style)}
                  onClick={() => onPick(style)}
                >
                  {style.name}
                </Button>
              ))}
          </div>
        </div>
      ))}
    </>
  );
}

/**
 * Home Styles cell-style gallery for the Sheet sidebar
 * (.agents/requirements/sheet-cell-styles.md). All style processing runs
 * server-side; this renders the gallery and sends commands. Preview
 * swatches are display formatting of catalogue data only.
 */
export function NamedStyleGallery({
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
    readScopedMirror(DENSITY_KEY) === 'comfortable' ? 'comfortable' : 'compact',
  );

  const refresh = useCallback(
    (workbook: SheetWorkbook | null) => {
      void catalogue(workbook)
        .then((result) => setStyles(result.styles))
        .catch(() => setStyles([]));
    },
    [catalogue],
  );

  // Initial catalogue load; later loads follow each operation (and a
  // changed catalogue/snapshot callback identity).
  useEffect(() => {
    refresh(snapshot());
  }, [refresh, snapshot]);

  const run = (action: (workbook: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>) => {
    const workbook = snapshot();
    if (!workbook) return;
    fireAndForget(
      'run sheet styles action',
      (async () => {
        try {
          const result = await action(workbook);
          apply(result.workbook);
          refresh(result.workbook);
          toast.add({ type: 'success', title: t('sheet.styles.done') });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };

  const selectedStyle = styles.find((style) => style.name === selected);
  const swatchPadding = density === 'comfortable' ? 'px-2 py-2' : 'px-1.5 py-1';

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.styles.title')}</p>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={range}
          onChange={(e) => setRange(e.target.value)}
          aria-label={t('sheet.styles.range')}
          placeholder={t('sheet.styles.range')}
        />
        <Button
          variant="ghost"
          size="default"
          type="button"
          className={btnCls}
          onClick={() => {
            const next = density === 'compact' ? 'comfortable' : 'compact';
            setDensity(next);
            writeScopedMirror(DENSITY_KEY, next);
          }}
        >
          {t(`sheet.styles.${density}`)}
        </Button>
        <Button
          variant="ghost"
          size="default"
          type="button"
          className={btnCls}
          onClick={() => refresh(snapshot())}
        >
          {t('sheet.styles.refresh')}
        </Button>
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
                <Button
                  variant="plain"
                  size="none"
                  key={style.name}
                  type="button"
                  aria-pressed={selected === style.name}
                  className={`min-w-0 shrink truncate rounded-md border text-start text-xs ${swatchPadding} ${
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
                </Button>
              ))}
            </div>
          </div>
        );
      })}
      <Input
        className={inputCls}
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        aria-label={t('sheet.styles.styleName')}
        placeholder={t('sheet.styles.styleName')}
      />
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="ghost"
          size="default"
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
        </Button>
        <Button
          variant="ghost"
          size="default"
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
        </Button>
        <Button
          variant="ghost"
          size="default"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) => deleteStyle?.(wb, selected) ?? Promise.resolve({ workbook: wb }))
          }
        >
          {t('sheet.styles.delete')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.format.fontColor')}
          placeholder={t('sheet.format.fontColor')}
        />
        <Input
          className={inputCls}
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.format.fillColor')}
          placeholder={t('sheet.format.fillColor')}
        />
        <Button
          variant="ghost"
          size="default"
          type="button"
          className={btnCls}
          aria-pressed={bold}
          onClick={() => setBold(!bold)}
        >
          {t('sheet.format.bold')}
        </Button>
        <Button
          variant="ghost"
          size="default"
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
        </Button>
      </div>
      <p className={headCls}>{t('sheet.styles.mergeTitle')}</p>
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={sourceId}
          onValueChange={(e) => setSourceId(e)}
          aria-label={t('sheet.styles.mergeSource')}
        >
          <option value="">{t('sheet.styles.mergeSource')}</option>
          {mergeSources.map((source) => (
            <option key={source.id} value={source.id}>
              {source.name}
            </option>
          ))}
        </ChoiceSelect>
        <ChoiceSelect
          className={inputCls}
          value={onConflict}
          onValueChange={(e) => setOnConflict(e as typeof onConflict)}
          aria-label={t('sheet.styles.onConflict')}
        >
          <option value="skip">{t('sheet.styles.skip')}</option>
          <option value="overwrite">{t('sheet.styles.overwrite')}</option>
          <option value="rename">{t('sheet.styles.rename')}</option>
        </ChoiceSelect>
        <Button
          variant="ghost"
          size="default"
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
        </Button>
      </div>
    </div>
  );
}
