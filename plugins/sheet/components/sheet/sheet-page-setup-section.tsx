import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { NumericInput, OptionalNumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { OptionalNumericInput } from '@/components/optional-numeric-input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { pageSetupInfo } from '@/lib/page-setup-info';
import { printTitlesRefs } from '@/lib/print-titles-refs';
import type { SheetPageSetup, SheetPaperSize, SheetWorkbook } from '@/lib/sheet-model';
import { type MarginPreset, PAPER_SIZES, type PageSetupPatch } from '@/lib/sheet-page-setup';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
const checkCls = 'flex items-center gap-1.5 px-1 text-xs';

type Result = Promise<{ workbook: SheetWorkbook }>;

interface Props {
  snapshot: () => SheetWorkbook | null;
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  setPageSetup: (workbook: SheetWorkbook, patch: PageSetupPatch) => Result;
  applyMarginPreset: (workbook: SheetWorkbook, preset: MarginPreset) => Result;
  setPrintArea: (workbook: SheetWorkbook, ranges: string[]) => Result;
  setPrintTitles: (workbook: SheetWorkbook, rows: string | null, columns: string | null) => Result;
  setPageBreak: (
    workbook: SheetWorkbook,
    axis: 'rows' | 'columns',
    index: number,
    present: boolean,
  ) => Result;
  resetPageBreaks: (workbook: SheetWorkbook) => Result;
  setHeaderFooter: (
    workbook: SheetWorkbook,
    patch: Partial<SheetPageSetup['headerFooter']>,
  ) => Result;
  copyPageSetup: (
    workbook: SheetWorkbook,
  ) => Promise<{ workbook: SheetWorkbook; copiedTo: string[] }>;
  setBackgroundPicture: (workbook: SheetWorkbook, picture: SheetBackgroundPicture | null) => Result;
}

/**
 * Page Layout > Page Setup & Scale to Fit for the Sheet sidebar
 * (slice 16): the Page Setup dialog's Page / Margins / Header &
 * Footer / Sheet groups. All processing runs server-side; the info
 * read here only renders current state.
 */
export function SheetPageSetupSection(props: Props) {
  const { t } = useTranslation();
  const [refresh, setRefresh] = useState(0);
  const [printArea, setPrintAreaText] = useState('');
  const [titleRows, setTitleRows] = useState('');
  const [titleColumns, setTitleColumns] = useState('');
  const [breakRow, setBreakRow] = useState('');
  const [breakColumn, setBreakColumn] = useState('');
  const info = useMemo(() => {
    void refresh;
    const wb = props.peek();
    return wb ? pageSetupInfo(wb) : null;
  }, [props, refresh]);
  const setup = info?.setup;
  const titles = setup ? printTitlesRefs(setup) : {};

  const run = (action: (wb: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet page setup action',
      (async () => {
        try {
          const result = await action(wb);
          props.apply(result.workbook);
          setRefresh((n) => n + 1);
          toast.add({ type: 'success', title: t('sheet.pageSetup.done') });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };
  const patch = (value: PageSetupPatch) => run((wb) => props.setPageSetup(wb, value));
  const number = (value: string) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  if (!setup || !info) return null;
  const hf = setup.headerFooter;
  const marginKeys = ['left', 'right', 'top', 'bottom', 'header', 'footer'] as const;
  const toggles: { key: keyof PageSetupPatch; label: string; value: boolean }[] = [
    {
      key: 'printGridlines',
      label: t('sheet.pageSetup.printGridlines'),
      value: setup.printGridlines,
    },
    { key: 'printHeadings', label: t('sheet.pageSetup.printHeadings'), value: setup.printHeadings },
    { key: 'blackAndWhite', label: t('sheet.pageSetup.blackAndWhite'), value: setup.blackAndWhite },
    { key: 'draft', label: t('sheet.pageSetup.draft'), value: setup.draft },
    {
      key: 'horizontalCentered',
      label: t('sheet.pageSetup.centerHorizontally'),
      value: setup.horizontalCentered,
    },
    {
      key: 'verticalCentered',
      label: t('sheet.pageSetup.centerVertically'),
      value: setup.verticalCentered,
    },
    { key: 'showGridLines', label: t('sheet.pageSetup.showGridLines'), value: setup.showGridLines },
    { key: 'showHeadings', label: t('sheet.pageSetup.showHeadings'), value: setup.showHeadings },
  ];

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.pageSetup.title')}</p>
      <p className="px-1 text-xs text-muted-foreground">
        {info.sheet}: {info.summary}
      </p>

      <p className={headCls}>{t('sheet.pageSetup.page')}</p>
      <select
        className={inputCls}
        value={setup.orientation}
        aria-label={t('sheet.pageSetup.orientation')}
        onChange={(e) => patch({ orientation: e.target.value as SheetPageSetup['orientation'] })}
      >
        <option value="portrait">{t('sheet.pageSetup.portrait')}</option>
        <option value="landscape">{t('sheet.pageSetup.landscape')}</option>
      </select>
      <select
        className={inputCls}
        value={setup.paperSize}
        aria-label={t('sheet.pageSetup.paperSize')}
        onChange={(e) => patch({ paperSize: e.target.value as SheetPaperSize })}
      >
        {PAPER_SIZES.map((paper) => (
          <option key={paper.id} value={paper.id}>
            {paper.label}
          </option>
        ))}
      </select>
      <label className={checkCls}>
        <input
          type="checkbox"
          checked={setup.fitToPage}
          onChange={(e) => patch({ fitToPage: e.target.checked })}
        />
        {t('sheet.pageSetup.fitTo')}
      </label>
      <div className="flex gap-1.5">
        <NumericInput
          className="h-7 px-2 text-xs"
          min={0}
          step={1}
          aria-label={t('sheet.pageSetup.fitWidth')}
          placeholder={t('sheet.pageSetup.fitWidth')}
          value={setup.fitToWidth}
          onChange={(fitToWidth) => patch({ fitToPage: true, fitToWidth })}
        />
        <NumericInput
          className="h-7 px-2 text-xs"
          min={0}
          step={1}
          aria-label={t('sheet.pageSetup.fitHeight')}
          placeholder={t('sheet.pageSetup.fitHeight')}
          value={setup.fitToHeight}
          onChange={(fitToHeight) => patch({ fitToPage: true, fitToHeight })}
        />
        <NumericInput
          className="h-7 px-2 text-xs"
          min={10}
          max={400}
          step={1}
          unit="%"
          aria-label={t('sheet.pageSetup.scale')}
          placeholder={t('sheet.pageSetup.scale')}
          value={setup.scale}
          onChange={(scale) => patch({ fitToPage: false, scale })}
        />
      </div>
      <select
        className={inputCls}
        value={setup.pageOrder}
        aria-label={t('sheet.pageSetup.pageOrder')}
        onChange={(e) => patch({ pageOrder: e.target.value as SheetPageSetup['pageOrder'] })}
      >
        <option value="downThenOver">{t('sheet.pageSetup.downThenOver')}</option>
        <option value="overThenDown">{t('sheet.pageSetup.overThenDown')}</option>
      </select>
      <NumericInput
        className="h-7 px-2 text-xs"
        min={0}
        step={1}
        aria-label={t('sheet.pageSetup.firstPageNumber')}
        placeholder={t('sheet.pageSetup.firstPageNumber')}
        value={setup.firstPageNumber ?? 1}
        onChange={(firstPageNumber) => patch({ firstPageNumber })}
      />

      <p className={headCls}>{t('sheet.pageSetup.margins')}</p>
      <div className="flex gap-1.5">
        {(['normal', 'wide', 'narrow'] as MarginPreset[]).map((preset) => (
          <Button
            variant="outline"
            size="sm"
            key={preset}
            type="button"
            className={btnCls}
            onClick={() => run((wb) => props.applyMarginPreset(wb, preset))}
          >
            {t(`sheet.pageSetup.margin_${preset}`)}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {marginKeys.map((key) => (
          <NumericInput
            key={key}
            className="h-7 px-2 text-xs"
            min={0}
            max={10}
            step={0.05}
            unit="in"
            aria-label={t(`sheet.pageSetup.margin_${key}`)}
            placeholder={t(`sheet.pageSetup.margin_${key}`)}
            value={setup.margins[key]}
            onChange={(value) => patch({ margins: { [key]: value } })}
          />
        ))}
      </div>

      <p className={headCls}>{t('sheet.pageSetup.headerFooter')}</p>
      {(
        [
          ['oddHeader', hf.oddHeader],
          ['oddFooter', hf.oddFooter],
          ['evenHeader', hf.evenHeader],
          ['evenFooter', hf.evenFooter],
          ['firstHeader', hf.firstHeader],
          ['firstFooter', hf.firstFooter],
        ] as const
      ).map(([key, value]) => (
        <input
          key={`${key}-${value}-${refresh}`}
          className={inputCls}
          defaultValue={value}
          aria-label={t(`sheet.pageSetup.${key}`)}
          placeholder={t(`sheet.pageSetup.${key}`)}
          onBlur={(e) => {
            if (e.target.value !== value)
              run((wb) => props.setHeaderFooter(wb, { [key]: e.target.value }));
          }}
        />
      ))}
      <label className={checkCls}>
        <input
          type="checkbox"
          checked={hf.differentFirst}
          onChange={(e) =>
            run((wb) => props.setHeaderFooter(wb, { differentFirst: e.target.checked }))
          }
        />
        {t('sheet.pageSetup.differentFirst')}
      </label>
      <label className={checkCls}>
        <input
          type="checkbox"
          checked={hf.differentOddEven}
          onChange={(e) =>
            run((wb) => props.setHeaderFooter(wb, { differentOddEven: e.target.checked }))
          }
        />
        {t('sheet.pageSetup.differentOddEven')}
      </label>

      <p className={headCls}>{t('sheet.pageSetup.sheet')}</p>
      <input
        className={inputCls}
        value={printArea}
        onChange={(e) => setPrintAreaText(e.target.value)}
        aria-label={t('sheet.pageSetup.printArea')}
        placeholder={`${t('sheet.pageSetup.printArea')}${info.printAreaRefs.length ? `: ${info.printAreaRefs.join(', ')}` : ''}`}
      />
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              props.setPrintArea(
                wb,
                printArea
                  .split(',')
                  .map((range) => range.trim())
                  .filter(Boolean),
              ),
            )
          }
        >
          {t('sheet.pageSetup.setPrintArea')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.setPrintArea(wb, []))}
        >
          {t('sheet.pageSetup.clearPrintArea')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <input
          className={inputCls}
          value={titleRows}
          onChange={(e) => setTitleRows(e.target.value)}
          aria-label={t('sheet.pageSetup.repeatRows')}
          placeholder={`${t('sheet.pageSetup.repeatRows')}${titles.rows ? `: ${titles.rows}` : ''}`}
        />
        <input
          className={inputCls}
          value={titleColumns}
          onChange={(e) => setTitleColumns(e.target.value)}
          aria-label={t('sheet.pageSetup.repeatColumns')}
          placeholder={`${t('sheet.pageSetup.repeatColumns')}${titles.columns ? `: ${titles.columns}` : ''}`}
        />
      </div>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run((wb) =>
            props.setPrintTitles(wb, titleRows.trim() || null, titleColumns.trim() || null),
          )
        }
      >
        {t('sheet.pageSetup.setPrintTitles')}
      </Button>
      <div className="flex gap-1.5">
        <OptionalNumericInput
          className="h-7 px-2 text-xs"
          min={2}
          step={1}
          value={breakRow === '' ? null : Number(breakRow)}
          onChange={(value) => setBreakRow(value === null ? '' : String(value))}
          aria-label={t('sheet.pageSetup.breakBeforeRow')}
          placeholder={t('sheet.pageSetup.breakBeforeRow')}
        />
        <OptionalNumericInput
          className="h-7 px-2 text-xs"
          min={2}
          step={1}
          value={breakColumn === '' ? null : Number(breakColumn)}
          onChange={(value) => setBreakColumn(value === null ? '' : String(value))}
          aria-label={t('sheet.pageSetup.breakBeforeColumn')}
          placeholder={t('sheet.pageSetup.breakBeforeColumn')}
        />
      </div>
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => {
            const row = number(breakRow);
            const column = number(breakColumn);
            if (row !== undefined) run((wb) => props.setPageBreak(wb, 'rows', row - 1, true));
            else if (column !== undefined)
              run((wb) => props.setPageBreak(wb, 'columns', column - 1, true));
          }}
        >
          {t('sheet.pageSetup.insertBreak')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.resetPageBreaks(wb))}
        >
          {t('sheet.pageSetup.resetBreaks')}
        </Button>
      </div>
      {(info.rowBreaks.length > 0 || setup.columnBreaks.length > 0) && (
        <p className="px-1 text-xs text-muted-foreground">
          {t('sheet.pageSetup.breaks')}:{' '}
          {[
            ...info.rowBreaks.map((row) => `R${row + 1}`),
            ...setup.columnBreaks.map((column) => `C${column + 1}`),
          ].join(', ')}
        </p>
      )}
      {toggles.map((toggle) => (
        <label key={toggle.key} className={checkCls}>
          <input
            type="checkbox"
            checked={toggle.value}
            onChange={(e) => patch({ [toggle.key]: e.target.checked } as PageSetupPatch)}
          />
          {toggle.label}
        </label>
      ))}
      <select
        className={inputCls}
        value={setup.comments}
        aria-label={t('sheet.pageSetup.comments')}
        onChange={(e) => patch({ comments: e.target.value as SheetPageSetup['comments'] })}
      >
        <option value="none">{t('sheet.pageSetup.commentsNone')}</option>
        <option value="asDisplayed">{t('sheet.pageSetup.commentsAsDisplayed')}</option>
        <option value="atEnd">{t('sheet.pageSetup.commentsAtEnd')}</option>
      </select>
      <select
        className={inputCls}
        value={setup.errors}
        aria-label={t('sheet.pageSetup.errors')}
        onChange={(e) => patch({ errors: e.target.value as SheetPageSetup['errors'] })}
      >
        <option value="displayed">{t('sheet.pageSetup.errorsDisplayed')}</option>
        <option value="blank">{t('sheet.pageSetup.errorsBlank')}</option>
        <option value="dash">{t('sheet.pageSetup.errorsDash')}</option>
        <option value="na">{t('sheet.pageSetup.errorsNa')}</option>
      </select>
      <p className={headCls}>
        {t('sheet.pageSetup.background', { defaultValue: 'Background picture (screen only)' })}
      </p>
      {setup.backgroundPicture && (
        <>
          <div
            role="img"
            aria-label={setup.backgroundPicture.name}
            className="h-16 rounded-md border"
            style={{
              backgroundImage: `url(data:${setup.backgroundPicture.mediaType};base64,${setup.backgroundPicture.dataBase64})`,
              backgroundRepeat: 'repeat',
            }}
          />
          <p className="px-1 text-xs text-muted-foreground">
            {setup.backgroundPicture.name}
            {info.backgroundPicture ? ` · ${info.backgroundPicture.bytes} B` : ''}
          </p>
        </>
      )}
      <input
        type="file"
        accept="image/png,image/jpeg,image/gif,image/bmp"
        className={inputCls}
        aria-label={t('sheet.pageSetup.backgroundChoose', {
          defaultValue: 'Choose background picture',
        })}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          run(async (wb) => {
            const mediaTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/bmp'] as const;
            const mediaType = mediaTypes.find((type) => type === file.type);
            if (!mediaType) throw new Error(`Unsupported background picture type: ${file.type}`);
            const bytes = new Uint8Array(await file.arrayBuffer());
            let binary = '';
            for (let i = 0; i < bytes.length; i += 0x8000)
              binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            return props.setBackgroundPicture(wb, {
              name: file.name,
              mediaType,
              dataBase64: btoa(binary),
            });
          });
        }}
      />
      {setup.backgroundPicture && (
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.setBackgroundPicture(wb, null))}
        >
          {t('sheet.pageSetup.backgroundClear', { defaultValue: 'Delete background' })}
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() => run((wb) => props.copyPageSetup(wb))}
      >
        {t('sheet.pageSetup.copyToAllSheets')}
      </Button>
    </div>
  );
}
