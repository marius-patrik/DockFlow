import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { extractPrintStyles } from '@/lib/document/extract-print-styles';
import { BUILDING_BLOCKS } from '@/lib/document/insert-text';
import { normalizePrintSettings } from '@/lib/document/normalize-print-settings';
import { planPrintJob } from '@/lib/document/plan-print-job';
import { prepareDocForPrint } from '@/lib/document/prepare-doc-for-print';
import { previewModel } from '@/lib/document/preview-model';
import { printWhatContent } from '@/lib/document/print-what-content';
import { printerById } from '@/lib/document/printer-by-id';
import {
  PAGES_PER_SHEET,
  PAPER_NAMES,
  PAPER_SOURCES,
  PRINT_WHAT,
  PRINTERS,
  type PrintSettings,
} from '@/lib/document/printing';
import type { PageSetup } from '@/lib/document-types';

export const PRINT_SETTINGS_KEY = 'dockflow-document-printing';

function loadSettings(): PrintSettings {
  try {
    return normalizePrintSettings(JSON.parse(readScopedMirror(PRINT_SETTINGS_KEY) ?? '{}'));
  } catch (error) {
    ignoreCaughtError(
      'read document print settings',
      error,
      'unreadable print settings read as the defaults',
    );
    return normalizePrintSettings(null);
  }
}

function storedProperties(): Record<string, string> {
  try {
    const raw = JSON.parse(readScopedMirror('dockflow-document-accessibility') ?? '{}') as {
      metadata?: Record<string, string>;
    };
    return raw.metadata ?? {};
  } catch (error) {
    ignoreCaughtError(
      'read document accessibility properties',
      error,
      'unreadable accessibility properties read as empty',
    );
    return {};
  }
}

function PrintToggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-1 text-xs">
      <input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

function PrintSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (next: string) => void;
}) {
  return (
    <label className="flex items-center gap-1 text-xs">
      {label}
      <select
        className="rounded border border-border bg-transparent px-1 py-0.5 text-xs"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Print bar (Word §18): printer + properties, copies/collate, page
 * range with live parse feedback, print-what listings, duplex,
 * orientation/paper overrides, pages per sheet, scale to paper,
 * markup/hidden/background/update options, paper sources, booklet,
 * and a Backstage-style preview (page navigation, zoom, margins
 * ruler) driven by the printing engine plan. Contract:
 * .agents/notes/requirements/document-printing.md.
 */
export function DocumentPrintBar({
  editor,
  pageSetup,
  pageCount,
  currentPage,
  onClose,
}: {
  editor: Editor;
  pageSetup: PageSetup;
  pageCount: number;
  currentPage: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<PrintSettings>(loadSettings);
  const [zoom, setZoom] = useState(40);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [status, setStatus] = useState('');

  const plan = useMemo(
    () => planPrintJob(settings, { pageCount, currentPage, pageSetup }),
    [settings, pageCount, currentPage, pageSetup],
  );
  const preview = useMemo(() => previewModel(plan, zoom, pageSetup), [plan, zoom, pageSetup]);
  const previewPage = preview.pages[Math.min(previewIndex, Math.max(0, preview.pages.length - 1))];
  const printer = printerById(settings.printerId);
  const listing = useMemo(() => {
    if (settings.printWhat === 'document') return null;
    return printWhatContent(settings.printWhat, {
      properties: storedProperties(),
      styles: extractPrintStyles(editor.getJSON()),
      autoText: BUILDING_BLOCKS.filter((block) => block.category === 'autotext').map((block) => ({
        name: block.name,
        text: block.content,
      })),
    });
  }, [settings.printWhat, editor]);

  const update = (patch: Partial<PrintSettings>) => {
    const next = normalizePrintSettings({ ...settings, ...patch });
    setSettings(next);
    setPreviewIndex(0);
    try {
      writeScopedMirror(PRINT_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Storage full/blocked: settings still apply for this session.
    }
  };

  const print = () => {
    const prepared = prepareDocForPrint(editor.getJSON(), settings);
    setStatus(
      t(
        'document.printPrepared',
        'Prepared: {{fields}} fields updated, {{hidden}} hidden runs removed. Opening print dialog…',
        { fields: prepared.fieldsUpdated, hidden: prepared.hiddenRunsRemoved },
      ),
    );
    window.print();
  };

  return (
    <section
      aria-label={t('document.printTitle', 'Print')}
      className="flex max-h-[32rem] shrink-0 flex-col gap-2 overflow-auto border-b border-border bg-(--shell-background) px-2 py-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <strong className="text-sm">{t('document.printTitle', 'Print')}</strong>
        <PrintSelect
          label={t('document.printPrinter', 'Printer')}
          value={settings.printerId}
          options={PRINTERS.map((entry) => ({ value: entry.id, label: entry.name }))}
          onChange={(printerId) => update({ printerId })}
        />
        <span className="text-xs text-muted-foreground">
          {t(
            'document.printPrinterProps',
            '{{dpi}} dpi · {{colour}} · {{duplex}} · max {{max}} copies',
            {
              dpi: printer.resolutionDpi,
              colour: printer.colour
                ? t('document.printColour', 'colour')
                : t('document.printMono', 'mono'),
              duplex: printer.duplex
                ? t('document.printDuplexCapable', 'duplex')
                : t('document.printSimplex', 'one-sided only'),
              max: printer.maxCopies,
            },
          )}
        </span>
        <span className="flex items-center gap-1 text-xs">
          {t('document.printCopies', 'Copies')}
          <NumericInput
            aria-label={t('document.printCopies', 'Copies')}
            min={1}
            max={printer.maxCopies}
            step={1}
            className="h-6 w-16 px-1 text-xs"
            value={settings.copies}
            onChange={(copies) => update({ copies })}
          />
        </span>
        <PrintToggle
          label={t('document.printCollate', 'Collate')}
          value={settings.collate}
          onChange={(collate) => update({ collate })}
        />
        <span className="flex-1" />
        <Button type="button" size="sm" onClick={print} disabled={!plan.selectedPages.length}>
          {t('document.printButton', 'Print')}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
          className="rounded p-1 hover:bg-muted"
        >
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <PrintSelect
          label={t('document.printRange', 'Pages')}
          value={settings.rangeMode}
          options={[
            { value: 'all', label: t('document.printRangeAll', 'All pages') },
            { value: 'current', label: t('document.printRangeCurrent', 'Current page') },
            { value: 'custom', label: t('document.printRangeCustom', 'Custom range') },
          ]}
          onChange={(rangeMode) => update({ rangeMode: rangeMode as PrintSettings['rangeMode'] })}
        />
        {settings.rangeMode === 'custom' ? (
          <Input
            className="h-6 w-44 px-1 text-xs"
            placeholder="1,3,5-12 · p1s2"
            aria-label={t('document.printRangeCustom', 'Custom range')}
            value={settings.customRange}
            onChange={(event) => update({ customRange: event.target.value })}
          />
        ) : null}
        <PrintSelect
          label={t('document.printFilter', 'Print')}
          value={settings.pageFilter}
          options={[
            { value: 'all', label: t('document.printFilterAll', 'All pages in range') },
            { value: 'odd', label: t('document.printFilterOdd', 'Odd pages') },
            { value: 'even', label: t('document.printFilterEven', 'Even pages') },
          ]}
          onChange={(pageFilter) =>
            update({ pageFilter: pageFilter as PrintSettings['pageFilter'] })
          }
        />
        <PrintSelect
          label={t('document.printWhat', 'Print what')}
          value={settings.printWhat}
          options={PRINT_WHAT.map((what) => ({
            value: what,
            label: t(`document.printWhatOption.${what}`, what),
          }))}
          onChange={(printWhat) => update({ printWhat: printWhat as PrintSettings['printWhat'] })}
        />
        <PrintSelect
          label={t('document.printDuplex', 'Sides')}
          value={settings.duplex}
          options={[
            { value: 'one-sided', label: t('document.printOneSided', 'One-sided') },
            {
              value: 'flip-long-edge',
              label: t('document.printFlipLong', 'Duplex, flip long edge'),
            },
            {
              value: 'flip-short-edge',
              label: t('document.printFlipShort', 'Duplex, flip short edge'),
            },
          ]}
          onChange={(duplex) => update({ duplex: duplex as PrintSettings['duplex'] })}
        />
        <PrintSelect
          label={t('document.printOrientation', 'Orientation')}
          value={settings.orientationOverride}
          options={[
            { value: 'document', label: t('document.printDocumentDefault', 'Document default') },
            { value: 'portrait', label: t('document.printPortrait', 'Portrait') },
            { value: 'landscape', label: t('document.printLandscape', 'Landscape') },
          ]}
          onChange={(orientationOverride) =>
            update({
              orientationOverride: orientationOverride as PrintSettings['orientationOverride'],
            })
          }
        />
        <PrintSelect
          label={t('document.printPaper', 'Paper')}
          value={settings.paperOverride}
          options={[
            { value: 'document', label: t('document.printDocumentDefault', 'Document default') },
            ...PAPER_NAMES.map((paper) => ({ value: paper, label: paper.toUpperCase() })),
          ]}
          onChange={(paperOverride) =>
            update({ paperOverride: paperOverride as PrintSettings['paperOverride'] })
          }
        />
        <PrintSelect
          label={t('document.printPerSheet', 'Pages per sheet')}
          value={String(settings.pagesPerSheet)}
          options={PAGES_PER_SHEET.map((count) => ({ value: String(count), label: String(count) }))}
          onChange={(pagesPerSheet) =>
            update({ pagesPerSheet: Number(pagesPerSheet) as PrintSettings['pagesPerSheet'] })
          }
        />
        <PrintSelect
          label={t('document.printScaleTo', 'Scale to paper')}
          value={settings.scaleToPaper}
          options={[
            { value: 'none', label: t('document.printNoScaling', 'No scaling') },
            ...PAPER_NAMES.map((paper) => ({ value: paper, label: paper.toUpperCase() })),
          ]}
          onChange={(scaleToPaper) =>
            update({ scaleToPaper: scaleToPaper as PrintSettings['scaleToPaper'] })
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <PrintToggle
          label={t('document.printMarkup', 'Print markup/comments')}
          value={settings.printMarkup}
          onChange={(printMarkup) => update({ printMarkup })}
        />
        <PrintToggle
          label={t('document.printHidden', 'Print hidden text')}
          value={settings.printHiddenText}
          onChange={(printHiddenText) => update({ printHiddenText })}
        />
        <PrintToggle
          label={t('document.printBackground', 'Print background colours/images')}
          value={settings.printBackground}
          onChange={(printBackground) => update({ printBackground })}
        />
        <PrintToggle
          label={t('document.printUpdateFields', 'Update fields before printing')}
          value={settings.updateFields}
          onChange={(updateFields) => update({ updateFields })}
        />
        <PrintToggle
          label={t('document.printUpdateLinks', 'Update linked data')}
          value={settings.updateLinkedData}
          onChange={(updateLinkedData) => update({ updateLinkedData })}
        />
        <PrintSelect
          label={t('document.printSourceFirst', 'First page source')}
          value={settings.sourceFirstPage}
          options={PAPER_SOURCES.map((source) => ({
            value: source,
            label: t(`document.printSourceOption.${source}`, source),
          }))}
          onChange={(sourceFirstPage) =>
            update({ sourceFirstPage: sourceFirstPage as PrintSettings['sourceFirstPage'] })
          }
        />
        <PrintSelect
          label={t('document.printSourceRest', 'Other pages source')}
          value={settings.sourceRest}
          options={PAPER_SOURCES.map((source) => ({
            value: source,
            label: t(`document.printSourceOption.${source}`, source),
          }))}
          onChange={(sourceRest) =>
            update({ sourceRest: sourceRest as PrintSettings['sourceRest'] })
          }
        />
        <PrintToggle
          label={t('document.printBooklet', 'Booklet (fold)')}
          value={settings.booklet}
          onChange={(booklet) => update({ booklet })}
        />
        {settings.booklet ? (
          <span className="flex items-center gap-1 text-xs">
            {t('document.printSheetsPerBooklet', 'Sheets per booklet (0 = all)')}
            <NumericInput
              aria-label={t('document.printSheetsPerBooklet', 'Sheets per booklet (0 = all)')}
              min={0}
              step={1}
              className="h-6 w-16 px-1 text-xs"
              value={settings.sheetsPerBooklet}
              onChange={(sheetsPerBooklet) => update({ sheetsPerBooklet })}
            />
          </span>
        ) : null}
      </div>

      {plan.rangeErrors.map((error) => (
        <p key={error} className="text-xs text-destructive">
          {error}
        </p>
      ))}
      {plan.warnings.map((warning) => (
        <p key={warning} className="text-xs text-muted-foreground">
          {warning}
        </p>
      ))}
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {t(
          'document.printSummary',
          '{{pages}} pages · {{sides}} sides · {{sheets}} sheets · {{copies}} copies · {{scale}}% · {{paper}} {{orientation}}',
          {
            pages: plan.summary.pages,
            sides: plan.summary.sides,
            sheets: plan.summary.sheets,
            copies: plan.summary.copies,
            scale: plan.summary.scalePercent,
            paper: plan.summary.paper.toUpperCase(),
            orientation: plan.summary.orientation,
          },
        )}
        {status ? ` — ${status}` : ''}
      </p>

      {listing ? (
        <div className="rounded border border-border p-2">
          <strong className="text-xs">{listing.title}</strong>
          <ul className="mt-1 max-h-40 overflow-auto text-xs">
            {listing.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : previewPage ? (
        <div className="flex items-start gap-3">
          <div>
            <div
              className="relative mb-1 flex justify-between text-micro text-muted-foreground"
              style={{ width: previewPage.widthPx }}
              aria-hidden="true"
            >
              {previewPage.rulerTicksCm.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
            <div
              className="dockflow-doc-print-preview relative border border-border bg-white text-black shadow"
              style={{ width: previewPage.widthPx, height: previewPage.heightPx }}
              role="img"
              aria-label={t('document.printPreviewPage', 'Sheet {{sheet}} {{side}}', {
                sheet: previewPage.sheet,
                side: previewPage.side,
              })}
            >
              {previewPage.placements.map((placement) => (
                <div
                  key={`${placement.page}-${placement.x}-${placement.y}`}
                  className="absolute flex items-center justify-center border border-dashed border-border text-xs"
                  style={{
                    left: `${placement.x * 100}%`,
                    top: `${placement.y * 100}%`,
                    width: `${placement.width * 100}%`,
                    height: `${placement.height * 100}%`,
                    padding: `${(preview.marginCm / 29.7) * 100}%`,
                  }}
                >
                  {placement.page === 0
                    ? t('document.printBlank', 'blank')
                    : t('document.printPageNo', 'Page {{page}}', { page: placement.page })}
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1 text-xs">
            <span>
              {t('document.printPreviewOf', 'Sheet {{sheet}} · {{side}} · {{index}} / {{total}}', {
                sheet: previewPage.sheet,
                side: t(`document.printSideOption.${previewPage.side}`, previewPage.side),
                index: Math.min(previewIndex + 1, preview.pages.length),
                total: preview.pages.length,
              })}
            </span>
            <div className="flex gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={previewIndex <= 0}
                onClick={() => setPreviewIndex((index) => Math.max(0, index - 1))}
              >
                {t('document.printPrev', 'Previous')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={previewIndex >= preview.pages.length - 1}
                onClick={() =>
                  setPreviewIndex((index) => Math.min(preview.pages.length - 1, index + 1))
                }
              >
                {t('document.printNext', 'Next')}
              </Button>
            </div>
            <label className="flex items-center gap-1">
              {t('document.printZoom', 'Zoom')} {zoom}%
              <input
                type="range"
                min={20}
                max={150}
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
              />
            </label>
            <span className="text-muted-foreground">
              {t('document.printMargins', 'Margins {{margin}} cm', { margin: preview.marginCm })}
            </span>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t('document.printNoPreview', 'Nothing to preview — select at least one page.')}
        </p>
      )}
    </section>
  );
}
