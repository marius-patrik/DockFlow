import type { CoverBlock } from '@dockflow/lib/document/insert-pages';

/**
 * Blank page: two empty page-break-before paragraphs. The first tops
 * the blank page, the second tops the page body text resumes on —
 * the same shape Word inserts (break, empty paragraph, break), and
 * each serialises to one Typst `#pagebreak()`.
 */
export function blankPageBlocks(): CoverBlock[] {
  return [
    { type: 'paragraph', attrs: { pageBreakBefore: true }, content: [] },
    { type: 'paragraph', attrs: { pageBreakBefore: true }, content: [] },
  ];
}
