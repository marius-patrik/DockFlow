import { hashProjectText } from './hash-project-text';
import type { ExternalChangeState, ProjectDocument } from './project-lifecycle';

/**
 * External-change detection: compare the hash we loaded/saved with
 * what is on disk now. Clean documents reload silently; dirty ones
 * need the reload / keep-mine prompt.
 */
export function externalChangeState(
  doc: ProjectDocument,
  diskText: string | null,
): { state: ExternalChangeState; prompt: boolean } {
  if (diskText === null) {
    return doc.dirty
      ? { state: 'deleted-dirty', prompt: true }
      : { state: 'deleted-clean', prompt: false };
  }
  if (doc.savedHash !== undefined && hashProjectText(diskText) === doc.savedHash) {
    return { state: 'unchanged', prompt: false };
  }
  return doc.dirty
    ? { state: 'changed-dirty-conflict', prompt: true }
    : { state: 'changed-clean', prompt: false };
}
