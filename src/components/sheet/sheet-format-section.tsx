import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { SHEET_FONTS, SHEET_NUMBER_FORMATS, type SheetFormatPatch } from '@/lib/sheet-format';
import type { SheetWorkbook } from '@/lib/sheet-model';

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
    void (async () => {
      try {
        const result = await action(workbook);
        apply(result.workbook);
        toast.add({ type: 'success', title: t('sheet.format.done') });
      } catch (error) {
        toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
      }
    })();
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
      <input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.format.range')}
        placeholder={t('sheet.format.range')}
      />
      <div className="flex gap-1.5">
        <select
          className={inputCls}
          value={fontFamily}
          onChange={(e) => setFontFamily(e.target.value)}
          aria-label={t('sheet.format.fontFamily')}
        >
          {SHEET_FONTS.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </select>
        <input
          className={inputCls}
          value={fontSize}
          onChange={(e) => setFontSize(e.target.value)}
          aria-label={t('sheet.format.fontSize')}
          placeholder={t('sheet.format.fontSize')}
        />
        <button
          type="button"
          className={btnCls}
          onClick={() => patch({ fontFamily, fontSize: Number(fontSize) || 11 })}
        >
          {t('sheet.format.apply')}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btnCls} onClick={() => patch({ fontSizeDelta: 1 })}>
          {t('sheet.format.fontBigger')}
        </button>
        <button type="button" className={btnCls} onClick={() => patch({ fontSizeDelta: -1 })}>
          {t('sheet.format.fontSmaller')}
        </button>
        {toggles.map((toggle) => (
          <button
            key={toggle.label}
            type="button"
            className={btnCls}
            onClick={() => patch(toggle.patch)}
          >
            {t(`sheet.format.${toggle.label}`)}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          aria-label={t('sheet.format.fontColor')}
          placeholder={t('sheet.format.fontColor')}
        />
        <button type="button" className={btnCls} onClick={() => patch({ fontColor })}>
          {t('sheet.format.apply')}
        </button>
        <input
          className={inputCls}
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          aria-label={t('sheet.format.fillColor')}
          placeholder={t('sheet.format.fillColor')}
        />
        <button type="button" className={btnCls} onClick={() => patch({ fillColor })}>
          {t('sheet.format.apply')}
        </button>
        <button type="button" className={btnCls} onClick={() => patch({ fillColor: null })}>
          {t('sheet.format.noFill')}
        </button>
      </div>
      <div className="flex gap-1.5">
        <select
          className={inputCls}
          value={borderPreset}
          onChange={(e) => setBorderPreset(e.target.value)}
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
        </select>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            patch({
              border: { preset: borderPreset as 'all', color: fontColor },
            })
          }
        >
          {t('sheet.format.apply')}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {alignments.map((alignment) => (
          <button
            key={alignment.label}
            type="button"
            className={btnCls}
            onClick={() => patch(alignment.patch)}
          >
            {t(`sheet.format.${alignment.label}`)}
          </button>
        ))}
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => merge(wb, range, 'center'))}
        >
          {t('sheet.format.mergeCenter')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => merge(wb, range, 'across'))}
        >
          {t('sheet.format.mergeAcross')}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() => run((wb) => merge(wb, range, 'cells'))}
        >
          {t('sheet.format.mergeCells')}
        </button>
        <button type="button" className={btnCls} onClick={() => run((wb) => unmerge(wb, range))}>
          {t('sheet.format.unmerge')}
        </button>
      </div>
      <p className={headCls}>{t('sheet.format.numberTitle')}</p>
      <div className="flex gap-1.5">
        <select
          className={inputCls}
          value={numberFormat}
          onChange={(e) => setNumberFormat(e.target.value)}
          aria-label={t('sheet.format.numberFormat')}
        >
          {SHEET_NUMBER_FORMATS.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={btnCls}
          onClick={() => patch({ numberFormat: customPattern || numberFormat })}
        >
          {t('sheet.format.apply')}
        </button>
      </div>
      <input
        className={inputCls}
        value={customPattern}
        onChange={(e) => setCustomPattern(e.target.value)}
        aria-label={t('sheet.format.customPattern')}
        placeholder={t('sheet.format.customPattern')}
      />
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btnCls} onClick={() => patch({ numberFormat: 'percent' })}>
          {t('sheet.format.percent')}
        </button>
        <button type="button" className={btnCls} onClick={() => patch({ numberFormat: 'comma' })}>
          {t('sheet.format.comma')}
        </button>
        <button type="button" className={btnCls} onClick={() => patch({ decimalsDelta: 1 })}>
          {t('sheet.format.decimalsMore')}
        </button>
        <button type="button" className={btnCls} onClick={() => patch({ decimalsDelta: -1 })}>
          {t('sheet.format.decimalsLess')}
        </button>
      </div>
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={sample}
          onChange={(e) => setSample(e.target.value)}
          aria-label={t('sheet.format.sample')}
          placeholder={t('sheet.format.sample')}
        />
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            void preview(Number(sample) || 0, customPattern || numberFormat).then(setPreviewText)
          }
        >
          {t('sheet.format.preview')}
        </button>
      </div>
      {previewText ? <p className="px-1 text-xs">{previewText}</p> : null}
    </div>
  );
}
