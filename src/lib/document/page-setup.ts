import {
  DEFAULT_DOCUMENT_PAGE_SETUP,
  type DocumentPageSetup,
  PAPER_SIZES,
  type PageMargins,
  pageMargins,
} from '@/lib/document';
import { normalizeDocumentDesign } from '@/lib/document/design';
import { normalizeHeaderFooter } from '@/lib/document/header-footer';
import {
  gutterMarginAdjust,
  layoutTypst,
  normalizeColumns,
  normalizeHyphenation,
  normalizeLineNumbers,
} from '@/lib/document/layout';
import { DEFAULT_PAGE_SETUP } from '@/lib/document-types';

/**
 * Page-setup validation + Typst preamble rewrite (perf budget:
 * scripts/perf-budget.ts). Split out of `@/lib/document` so the shell
 * chunk — which imports document ids/path helpers eagerly via the
 * layout engine, panel registry and app store — does not carry the
 * design/header-footer/layout normalizers. Only the lazy Document
 * panel (and its unit test) imports this module.
 */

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

function typstCm(value: number): string {
  return `${Number(value.toFixed(3))}cm`;
}

/**
 * Rewrite the `paper:` / `margin:` clauses of the first
 * `#set page(…)` in a generated Typst preamble so the full paper size
 * and per-side (or mirrored inside/outside) margins reach the
 * compiler. Sources whose page setup the server preamble already
 * expresses in full simply get the same values written back.
 */
export function applyPageSetupToTypstSource(source: string, setup: DocumentPageSetup): string {
  const margins = pageMargins(setup);
  const gutter = gutterMarginAdjust(setup);
  const top = margins.topCm + gutter.topCm;
  const left = margins.leftCm + gutter.leftCm;
  const marginClause = setup.mirroredMargins
    ? `margin: (top: ${typstCm(top)}, bottom: ${typstCm(margins.bottomCm)}, inside: ${typstCm(left)}, outside: ${typstCm(margins.rightCm)})`
    : `margin: (top: ${typstCm(top)}, bottom: ${typstCm(margins.bottomCm)}, left: ${typstCm(left)}, right: ${typstCm(margins.rightCm)})`;
  const paper = PAPER_SIZES[setup.paper];
  const { pageClauses, lines } = layoutTypst(setup, paper);
  const marker = '#set page(';
  const at = source.indexOf(marker);
  if (at === -1) return source;
  let depth = 0;
  let end = -1;
  for (let i = at + marker.length - 1; i < source.length; i += 1) {
    if (source[i] === '(') depth += 1;
    else if (source[i] === ')') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) return source;
  let clauses = source.slice(at + marker.length, end);
  clauses = clauses.replace(/margin:\s*(\([^)]*\)|[0-9.]+cm)/, marginClause);
  if (setup.customPaperCm) {
    clauses = clauses.replace(/paper:\s*"[^"]*",?\s*/, '');
  } else {
    clauses = clauses.replace(/paper:\s*"[^"]*"/, `paper: "${setup.paper}"`);
  }
  const extra = pageClauses.filter((clause) => !clauses.includes(clause.split(':')[0] ?? ''));
  if (extra.length) clauses = `${clauses.replace(/,?\s*$/, '')}, ${extra.join(', ')}`;
  const rewritten = `${source.slice(0, at)}${marker}${clauses})${source.slice(end + 1)}`;
  if (!lines.length || lines.every((line) => rewritten.includes(line))) return rewritten;
  const firstBreak = rewritten.indexOf('\n');
  return `${rewritten.slice(0, firstBreak)}\n${lines.join('\n')}${rewritten.slice(firstBreak)}`;
}
