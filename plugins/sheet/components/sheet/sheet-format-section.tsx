import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  SHEET_FONTS,
  SHEET_NUMBER_FORMATS,
  type SheetFormatPatch,
} from '../../functions/sheet-format';
import type { SheetWorkbook } from '../../functions/sheet-model';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  format: (
    workbook: SheetWorkbook,
    range: string,
    format: SheetFormatPatch,
  ) => Promise<{ workbook: SheetWorkbook }>;
  merge: (
    workbook: SheetWorkbook,
    range: string,
    mode: 'center' | 'across' | 'cells',
  ) => Promise<{ workbook: SheetWorkbook }>;
  unmerge: (workbook: SheetWorkbook, range: string) => Promise<{ workbook: SheetWorkbook }>;
  preview: (value: number, pattern: string) => Promise<string>;
}

/**
 * Home Font/Alignment/Number formatting for the Sheet sidebar
 * (slice 11). Formatting runs server-side; this renders controls.
 */
export function SheetFormatSection({ snapshot, apply, format, merge, unmerge, preview }: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1:B2');
  const [fontFamily, setFontFamily] = useState('Calibri');
  const [fontSize, setFontSize] = useState('11');
  const [fontColor, setFontColor] = useState('#000000');
  const [fillColor, setFillColor] = useState('#ffff00');
  const [borderPreset, setBorderPreset] = useState('all');
  const [numberFormat, setNumberFormat] = useState('general');
  const [customPattern, setCustomPattern] = useState('');
  const [sample, setSample] = useState('1234.567');
  const [previewText, setPreviewText] = useState('');

  const run = (action: (workbook: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>) => {
    const workbook = snapshot();
    if (!workbook) return;
    fireAndForget(
      'run sheet format action',
      (async () => {
        try {
          const result = await action(workbook);
          apply(result.workbook);
          toast.add({ type: 'success', title: t('sheet.format.done') });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };
  const patch = (value: SheetFormatPatch) => run((wb) => format(wb, range, value));

  const toggles: { label: string; patch: SheetFormatPatch }[] = [
    { label: 'bold', patch: { bold: true } },
    { label: 'italic', patch: { italic: true } },
    { label: 'underline', patch: { underline: 'single' } },
    { label: 'doubleUnderline', patch: { underline: 'double' } },
    { label: 'strikethrough', patch: { strikethrough: true } },
    { label: 'superscript', patch: { baseline: 'superscript' } },
    { label: 'subscript', patch: { baseline: 'subscript' } },
    { label: 'wrap', patch: { wrap: true } },
    { label: 'shrink', patch: { shrinkToFit: true } },
    { label: 'clearFormats', patch: { clearFormats: true } },
  ];
  const alignments: { label: string; patch: SheetFormatPatch }[] = [
    { label: 'alignLeft', patch: { horizontal: 'left' } },
    { label: 'alignCenter', patch: { horizontal: 'center' } },
    { label: 'alignRight', patch: { horizontal: 'right' } },
    { label: 'justify', patch: { horizontal: 'justify' } },
    { label: 'alignTop', patch: { vertical: 'top' } },
    { label: 'alignMiddle', patch: { vertical: 'middle' } },
    { label: 'alignBottom', patch: { vertical: 'bottom' } },
    { label: 'indentMore', patch: { indentDelta: 1 } },
    { label: 'indentLess', patch: { indentDelta: -1 } },
  ];

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.format.title')}</p>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.format.range')}
        placeholder={t('sheet.format.range')}
      />
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={fontFamily}
          onValueChange={(e) => setFontFamily(e)}
          aria-label={t('sheet.format.fontFamily')}
        >
          {SHEET_FONTS.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </ChoiceSelect>
        <Input
          className={inputCls}
          value={fontSize}
          onChange={(e) => setFontSize(e.target.value)}
          aria-label={t('sheet.format.fontSize')}
          placeholder={t('sheet.format.fontSize')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ fontFamily, fontSize: Number(fontSize) || 11 })}
        >
          {t('sheet.format.apply')}
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ fontSizeDelta: 1 })}
        >
          {t('sheet.format.fontBigger')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ fontSizeDelta: -1 })}
        >
          {t('sheet.format.fontSmaller')}
        </Button>
        {toggles.map((toggle) => (
          <Button
            variant="outline"
            size="sm"
            key={toggle.label}
            type="button"
            className={btnCls}
            onClick={() => patch(toggle.patch)}
          >
            {t(`sheet.format.${toggle.label}`)}
          </Button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.format.fontColor')}
          placeholder={t('sheet.format.fontColor')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ fontColor })}
        >
          {t('sheet.format.apply')}
        </Button>
        <Input
          className={inputCls}
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.format.fillColor')}
          placeholder={t('sheet.format.fillColor')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ fillColor })}
        >
          {t('sheet.format.apply')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ fillColor: null })}
        >
          {t('sheet.format.noFill')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={borderPreset}
          onValueChange={(e) => setBorderPreset(e)}
          aria-label={t('sheet.format.borders')}
        >
          {[
            'all',
            'outside',
            'thickBox',
            'bottom',
            'top',
            'left',
            'right',
            'doubleBottom',
            'inside',
            'none',
          ].map((preset) => (
            <option key={preset} value={preset}>
              {t(`sheet.format.border.${preset}`)}
            </option>
          ))}
        </ChoiceSelect>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            patch({
              border: { preset: borderPreset as 'all', color: fontColor },
            })
          }
        >
          {t('sheet.format.apply')}
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {alignments.map((alignment) => (
          <Button
            variant="outline"
            size="sm"
            key={alignment.label}
            type="button"
            className={btnCls}
            onClick={() => patch(alignment.patch)}
          >
            {t(`sheet.format.${alignment.label}`)}
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => merge(wb, range, 'center'))}
        >
          {t('sheet.format.mergeCenter')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => merge(wb, range, 'across'))}
        >
          {t('sheet.format.mergeAcross')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => merge(wb, range, 'cells'))}
        >
          {t('sheet.format.mergeCells')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => unmerge(wb, range))}
        >
          {t('sheet.format.unmerge')}
        </Button>
      </div>
      <p className={headCls}>{t('sheet.format.numberTitle')}</p>
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={numberFormat}
          onValueChange={(e) => setNumberFormat(e)}
          aria-label={t('sheet.format.numberFormat')}
        >
          {SHEET_NUMBER_FORMATS.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </ChoiceSelect>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ numberFormat: customPattern || numberFormat })}
        >
          {t('sheet.format.apply')}
        </Button>
      </div>
      <Input
        className={inputCls}
        value={customPattern}
        onChange={(e) => setCustomPattern(e.target.value)}
        aria-label={t('sheet.format.customPattern')}
        placeholder={t('sheet.format.customPattern')}
      />
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ numberFormat: 'percent' })}
        >
          {t('sheet.format.percent')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ numberFormat: 'comma' })}
        >
          {t('sheet.format.comma')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ decimalsDelta: 1 })}
        >
          {t('sheet.format.decimalsMore')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => patch({ decimalsDelta: -1 })}
        >
          {t('sheet.format.decimalsLess')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={sample}
          onChange={(e) => setSample(e.target.value)}
          aria-label={t('sheet.format.sample')}
          placeholder={t('sheet.format.sample')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void preview(Number(sample) || 0, customPattern || numberFormat).then(setPreviewText)
          }
        >
          {t('sheet.format.preview')}
        </Button>
      </div>
      {previewText ? <p className="px-1 text-xs">{previewText}</p> : null}
    </div>
  );
}
