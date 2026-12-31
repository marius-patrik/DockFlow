import type { DocumentRevision, MarkupFilter } from './review';

export function visibleRevisions(
  revisions: DocumentRevision[],
  filter: MarkupFilter,
): DocumentRevision[] {
  if (filter.mode === 'none' || filter.mode === 'original') return [];
  return revisions.filter((rev) => {
    if (filter.authors.length && !filter.authors.includes(rev.author)) return false;
    if (rev.kind === 'format') return filter.showFormatting;
    return filter.showInsertionsDeletions;
  });
}
