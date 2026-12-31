import type { SectionProperties } from '@dockflow/lib/document-types';
import { normalizeColumns } from '@dockflow/plugin-document/functions/normalize-columns';
import { normalizeHeaderFooter } from '@dockflow/plugin-document/functions/normalize-header-footer';
import { normalizeLineNumbers } from '@dockflow/plugin-document/functions/normalize-line-numbers';
import { PAPERS } from './sections';
import { oneOf } from './sections-one-of';

function num(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : undefined;
}

/** Junk-tolerant normalisation; unknown keys dropped, caps honoured. */
export function normalizeSectionProperties(value: unknown): SectionProperties {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const out: SectionProperties = {};
  const paper = oneOf(raw.paper, PAPERS);
  if (paper) out.paper = paper;
  const orientation = oneOf(raw.orientation, ['portrait', 'landscape'] as const);
  if (orientation) out.orientation = orientation;
  if (raw.customPaperCm && typeof raw.customPaperCm === 'object') {
    const c = raw.customPaperCm as Record<string, unknown>;
    const widthCm = num(c.widthCm, 1, 200);
    const heightCm = num(c.heightCm, 1, 200);
    if (widthCm && heightCm) out.customPaperCm = { widthCm, heightCm };
  } else if (raw.customPaperCm === null) out.customPaperCm = null;
  const marginCm = num(raw.marginCm, 0, 20);
  if (marginCm !== undefined) out.marginCm = marginCm;
  const gutterCm = num(raw.gutterCm, 0, 10);
  if (gutterCm !== undefined) out.gutterCm = gutterCm;
  const gutterPosition = oneOf(raw.gutterPosition, ['left', 'top'] as const);
  if (gutterPosition) out.gutterPosition = gutterPosition;
  if (raw.columns && typeof raw.columns === 'object') {
    out.columns = normalizeColumns(raw.columns);
  }
  if (raw.lineNumbers && typeof raw.lineNumbers === 'object') {
    out.lineNumbers = normalizeLineNumbers(raw.lineNumbers);
  }
  const verticalAlign = oneOf(raw.verticalAlign, ['top', 'center', 'justified', 'bottom'] as const);
  if (verticalAlign) out.verticalAlign = verticalAlign;
  const headerDistanceCm = num(raw.headerDistanceCm, 0, 10);
  if (headerDistanceCm !== undefined) out.headerDistanceCm = headerDistanceCm;
  const footerDistanceCm = num(raw.footerDistanceCm, 0, 10);
  if (footerDistanceCm !== undefined) out.footerDistanceCm = footerDistanceCm;
  if (raw.headerFooter && typeof raw.headerFooter === 'object') {
    out.headerFooter = normalizeHeaderFooter(raw.headerFooter);
  }
  const footnotePlacement = oneOf(raw.footnotePlacement, [
    'page',
    'section-end',
    'document-end',
  ] as const);
  if (footnotePlacement) out.footnotePlacement = footnotePlacement;
  const endnotePlacement = oneOf(raw.endnotePlacement, ['section-end', 'document-end'] as const);
  if (endnotePlacement) out.endnotePlacement = endnotePlacement;
  return out;
}
