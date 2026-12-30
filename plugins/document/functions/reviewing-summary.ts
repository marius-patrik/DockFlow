import type { DocumentComment, DocumentRevision } from './review';

export function reviewingSummary(revisions: DocumentRevision[], comments: DocumentComment[]) {
  const byAuthor = new Map<string, number>();
  for (const rev of revisions) byAuthor.set(rev.author, (byAuthor.get(rev.author) ?? 0) + 1);
  return {
    total: revisions.length,
    insertions: revisions.filter((r) => r.kind === 'insert').length,
    deletions: revisions.filter((r) => r.kind === 'delete').length,
    formatting: revisions.filter((r) => r.kind === 'format').length,
    moves: revisions.filter((r) => r.kind === 'move').length,
    comments: comments.length,
    unresolvedComments: comments.filter((c) => !c.resolved).length,
    authors: [...byAuthor.entries()].map(([author, count]) => ({ author, count })),
  };
}
