import type { DocumentRevision } from './review';

/** Accept/reject one revision inside a compare/combine result set. */
export function settleComparedRevision(
  revisions: DocumentRevision[],
  id: string,
  action: 'accept' | 'reject',
): { revisions: DocumentRevision[]; appliedText: string } {
  const target = revisions.find((r) => r.id === id);
  if (!target) return { revisions, appliedText: '' };
  const appliedText =
    action === 'accept'
      ? target.kind === 'insert'
        ? target.text
        : ''
      : target.kind === 'delete'
        ? target.text
        : '';
  return { revisions: revisions.filter((r) => r.id !== id), appliedText };
}
