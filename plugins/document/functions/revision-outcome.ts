import type { DocumentRevision } from './review';

/** What accepting/rejecting does to the marked text. */
export function revisionOutcome(
  revision: DocumentRevision,
  action: 'accept' | 'reject',
): 'keep-text' | 'remove-text' {
  if (revision.kind === 'delete') return action === 'accept' ? 'remove-text' : 'keep-text';
  if (revision.kind === 'insert' || revision.kind === 'move')
    return action === 'accept' ? 'keep-text' : 'remove-text';
  return 'keep-text'; // format: text always stays
}
