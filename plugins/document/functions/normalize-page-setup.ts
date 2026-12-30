import {
  DEFAULT_DOCUMENT_PAGE_SETUP,
  type DocumentPageSetup,
  PAPER_SIZES,
  type PageMargins,
<<<<<<<< HEAD:plugins/document/functions/normalize-page-setup.ts
} from '@/lib/document';
import { normalizeDocumentDesign } from '@/lib/document/design';
import { normalizeColumns } from '@/lib/document/normalize-columns';
import { normalizeHeaderFooter } from '@/lib/document/normalize-header-footer';
import { normalizeHyphenation } from '@/lib/document/normalize-hyphenation';
import { normalizeLineNumbers } from '@/lib/document/normalize-line-numbers';
import { DEFAULT_PAGE_SETUP } from '@/lib/document-types';
========
  pageMargins,
} from '@dockflow/lib/document-page-setup';
import { DEFAULT_PAGE_SETUP } from '@dockflow/lib/document-types';
import { normalizeDocumentDesign } from './design';
import { normalizeHeaderFooter } from './header-footer';
import {
  gutterMarginAdjust,
  layoutTypst,
  normalizeColumns,
  normalizeHyphenation,
  normalizeLineNumbers,
} from './layout';
>>>>>>>> origin/agent/strangler-database:plugins/document/functions/page-setup.ts

function clampedNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/**
 * Validate a persisted page setup (mirror / account state, possibly
 * from an older build): unknown paper sizes fall back to A4, margins
 * are clamped to a printable range, missing fields take defaults.
 */
export function normalizePageSetup(value: unknown): DocumentPageSetup {
  if (!value || typeof value !== 'object') return DEFAULT_DOCUMENT_PAGE_SETUP;
  const raw = value as Partial<DocumentPageSetup>;
  const marginCm = clampedNumber(raw.marginCm, DEFAULT_PAGE_SETUP.marginCm, 0, 10);
  const rawMargins =
    raw.margins && typeof raw.margins === 'object' ? (raw.margins as Partial<PageMargins>) : null;
  const margins: PageMargins = rawMargins
    ? {
        topCm: clampedNumber(rawMargins.topCm, marginCm, 0, 10),
        bottomCm: clampedNumber(rawMargins.bottomCm, marginCm, 0, 10),
        leftCm: clampedNumber(rawMargins.leftCm, marginCm, 0, 10),
        rightCm: clampedNumber(rawMargins.rightCm, marginCm, 0, 10),
      }
    : { topCm: marginCm, bottomCm: marginCm, leftCm: marginCm, rightCm: marginCm };
  return {
    paper: raw.paper && raw.paper in PAPER_SIZES ? raw.paper : DEFAULT_PAGE_SETUP.paper,
    marginCm,
    margins,
    mirroredMargins: raw.mirroredMargins === true,
    fontFamily:
      typeof raw.fontFamily === 'string' && raw.fontFamily
        ? raw.fontFamily
        : DEFAULT_PAGE_SETUP.fontFamily,
    fontSizePt: clampedNumber(raw.fontSizePt, DEFAULT_PAGE_SETUP.fontSizePt, 6, 72),
    header: typeof raw.header === 'string' ? raw.header : '',
    footer: typeof raw.footer === 'string' ? raw.footer : '',
    pageNumbers: raw.pageNumbers !== false,
    orientation: raw.orientation === 'landscape' ? 'landscape' : 'portrait',
    customPaperCm:
      raw.customPaperCm && typeof raw.customPaperCm === 'object'
        ? {
            widthCm: clampedNumber(raw.customPaperCm.widthCm, 21, 5, 100),
            heightCm: clampedNumber(raw.customPaperCm.heightCm, 29.7, 5, 100),
          }
        : null,
    gutterCm: clampedNumber(raw.gutterCm, 0, 0, 5),
    gutterPosition: raw.gutterPosition === 'top' ? 'top' : 'left',
    columns: normalizeColumns(raw.columns),
    lineNumbers: normalizeLineNumbers(raw.lineNumbers),
    hyphenation: normalizeHyphenation(raw.hyphenation),
    verticalAlign: (['top', 'center', 'justified', 'bottom'] as const).includes(
      raw.verticalAlign as 'top',
    )
      ? raw.verticalAlign
      : 'top',
    headerDistanceCm: clampedNumber(raw.headerDistanceCm, 1.27, 0, 10),
    footerDistanceCm: clampedNumber(raw.footerDistanceCm, 1.27, 0, 10),
    headerFooter: raw.headerFooter
      ? normalizeHeaderFooter(raw.headerFooter, {
          header: typeof raw.header === 'string' ? raw.header : '',
          footer: typeof raw.footer === 'string' ? raw.footer : '',
          pageNumbers: raw.pageNumbers !== false,
        })
      : undefined,
    design: raw.design ? normalizeDocumentDesign(raw.design) : undefined,
  };
}
