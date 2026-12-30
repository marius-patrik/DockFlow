import { normalizeRevision } from './normalize-revision';
import type { DocumentRevision } from './review';

/** Combine revision sets from multiple documents, deduped by id. */
export function combineRevisions(sets: DocumentRevision[][]): DocumentRevision[] {
  const seen = new Set<string>();
  const out: DocumentRevision[] = [];
  for (const set of sets)
    for (const rev of set.map(normalizeRevision))
      if (!seen.has(rev.id)) {
        seen.add(rev.id);
        out.push(rev);
      }
  return out.sort((x, y) => x.createdAt - y.createdAt);
}
