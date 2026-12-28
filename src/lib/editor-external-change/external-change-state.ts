export type ExternalChangeState = 'in-sync' | 'reload' | 'conflict';

/**
 * Decide what an editor does when the file on disk may have moved.
 * `baseline` is the content the draft started from, `disk` the latest
 * read, `draft` the unsaved buffer (null = untouched). A clean buffer
 * reloads silently; a dirty buffer facing different disk content is a
 * conflict the user resolves — saving must never silently overwrite
 * an external change, and reloading must never silently drop a draft.
 * A draft that already equals the disk content is in sync (our own
 * save echoing back through the poll).
 */
export function externalChangeState(
  baseline: string,
  disk: string,
  draft: string | null,
): ExternalChangeState {
  if (disk === baseline) return 'in-sync';
  if (draft === null || draft === baseline || draft === disk) return 'reload';
  return 'conflict';
}
