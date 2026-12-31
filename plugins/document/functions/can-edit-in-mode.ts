import type { OpenMode } from './backstage';

/** Word: read-only and Protected View block edits; Open Copy edits the copy. */
export function canEditInMode(mode: OpenMode): boolean {
  return mode === 'edit' || mode === 'copy';
}
