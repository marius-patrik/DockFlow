import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { SheetPageSetup, SheetPaperSize } from '@dockflow/lib/sheet/sheet-model';

/**
 * Page Layout > Page Setup & Scale to Fit engine
 * (.agents/requirements/sheet-page-setup.md). Pure functions over
 * SheetWorkbook; procedures run them server-side. Row page breaks
 * share the slice-14 outline store; column breaks live on the setup.
 */

export const PAPER_SIZES: { id: SheetPaperSize; code: number; label: string }[] = [
  { id: 'letter', code: 1, label: 'Letter' },
  { id: 'tabloid', code: 3, label: 'Tabloid' },
  { id: 'legal', code: 5, label: 'Legal' },
  { id: 'statement', code: 6, label: 'Statement' },
  { id: 'executive', code: 7, label: 'Executive' },
  { id: 'a3', code: 8, label: 'A3' },
  { id: 'a4', code: 9, label: 'A4' },
  { id: 'a5', code: 11, label: 'A5' },
  { id: 'b4', code: 12, label: 'B4 (JIS)' },
  { id: 'b5', code: 13, label: 'B5 (JIS)' },
  { id: 'envelope10', code: 20, label: 'Envelope #10' },
  { id: 'envelopeDl', code: 27, label: 'Envelope DL' },
  { id: 'envelopeC5', code: 28, label: 'Envelope C5' },
  { id: 'envelopeMonarch', code: 37, label: 'Envelope Monarch' },
];

export type MarginPreset = 'normal' | 'wide' | 'narrow';

/** Excel margin presets, inches. */
export const MARGIN_PRESETS: Record<MarginPreset, SheetPageSetup['margins']> = {
  normal: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
  wide: { left: 1, right: 1, top: 1, bottom: 1, header: 0.5, footer: 0.5 },
  narrow: { left: 0.25, right: 0.25, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
};

export interface PageSetupInfo {
  sheet: string;
  setup: SheetPageSetup;
  /** Manual row breaks (0-based, break before the row), outline store. */
  rowBreaks: number[];
  printAreaRefs: string[];
  /** Screen-only background picture readout (bytes decoded size). */
  backgroundPicture?: { name: string; mediaType: string; bytes: number } | undefined;
  summary: string;
}

export type PageSetupPatch = PartialUndefined<
  Omit<
    SheetPageSetup,
    'margins' | 'printArea' | 'printTitles' | 'columnBreaks' | 'headerFooter' | 'backgroundPicture'
  >
> & {
  margins?: PartialUndefined<SheetPageSetup['margins']> | undefined;
};

export type SheetBackgroundPicture = NonNullable<SheetPageSetup['backgroundPicture']>;

/** Decoded-size cap for a sheet background picture (Excel has none;
 * the workbook JSON carries the bytes, so keep it bounded). */
export const BACKGROUND_PICTURE_MAX_BYTES = 8 * 1024 * 1024;

export interface HeaderFooterContext {
  page: number;
  pages: number;
  /** ISO date/datetime for &D/&T; defaults to now. */
  date?: string | undefined;
  fileName?: string | undefined;
  path?: string | undefined;
}

export { applyMarginPreset } from '@dockflow/lib/sheet/apply-margin-preset';
export { copyPageSetup } from '@dockflow/lib/sheet/copy-page-setup';
export { resetPageBreaks } from '@dockflow/lib/sheet/reset-page-breaks';
export { setBackgroundPicture } from '@dockflow/lib/sheet/set-background-picture';
export { setHeaderFooter } from '@dockflow/lib/sheet/set-header-footer';
export { setPageBreak } from '@dockflow/lib/sheet/set-page-break';
export { setPageSetup } from '@dockflow/lib/sheet/set-page-setup';
export { setPrintArea } from '@dockflow/lib/sheet/set-print-area';
export { setPrintTitles } from '@dockflow/lib/sheet/set-print-titles';
