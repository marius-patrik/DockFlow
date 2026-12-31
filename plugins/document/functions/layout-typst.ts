import type { PageSetup } from '@dockflow/lib/document-types';
import { resolveLayout } from './resolve-layout';

function cm(value: number): string {
  return `${Number(value.toFixed(3))}cm`;
}

/**
 * Typst clauses for the resolved layout: page size/orientation/columns
 * go in `#set page(…)`; column gutter, line numbering and hyphenation
 * are following `#set` lines. Margin clause is the caller's (per-side
 * margins live in DocumentPageSetup); gutter folds into it via
 * `gutterMarginAdjust`.
 */
export function layoutTypst(
  setup: Omit<PageSetup, 'paper'> & { paper?: string | undefined },
  paperCm?: { widthCm: number; heightCm: number },
) {
  const layout = resolveLayout(setup, paperCm);
  const pageClauses: string[] = [];
  if (layout.customPaper) {
    pageClauses.push(`width: ${cm(layout.widthCm)}`, `height: ${cm(layout.heightCm)}`);
  } else if (layout.orientation === 'landscape') {
    pageClauses.push('flipped: true');
  }
  if (layout.columns.count > 1) pageClauses.push(`columns: ${layout.columns.count}`);
  const lines: string[] = [];
  if (layout.columns.count > 1 && layout.columns.spacingCm !== 1.27) {
    lines.push(`#set columns(gutter: ${cm(layout.columns.spacingCm)})`);
  }
  if (layout.lineNumbers.mode !== 'none') {
    lines.push(
      `#set par.line(numbering: "1", number-clearance: ${cm(layout.lineNumbers.distanceCm)})`,
    );
  }
  if (layout.hyphenation.mode === 'automatic') {
    lines.push('#set text(hyphenate: true)');
  }
  return { layout, pageClauses, lines };
}
