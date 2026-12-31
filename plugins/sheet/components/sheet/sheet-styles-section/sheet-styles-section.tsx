import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import type { SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { CellStyleEntry } from '@dockflow/plugin-sheet/functions/sheet-styles';
import { cellStyleCatalogue } from '@dockflow/plugin-sheet/functions/sheet-styles-cell-style-catalogue';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MergeControls } from './merge-controls';
import { NamedStyleGallery } from './named-style-gallery';
import { btnCls, headCls, inputCls, type Props } from './part-01';
import { StyleGallery } from './style-gallery';
import { TableStyleControls } from './table-style-controls';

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
