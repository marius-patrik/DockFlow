import type { ProjectDocument, SavePlanEntry } from './project-lifecycle';

/** Save project: every dirty writable document, one command. */
export function planSaveAll(documents: ProjectDocument[]): {
  entries: SavePlanEntry[];
  toSave: string[];
  blockedReadOnly: string[];
} {
  const entries = documents.map((doc): SavePlanEntry => {
    if (!doc.dirty) return { path: doc.path, action: 'skip-clean', reason: 'no changes' };
    if (doc.readOnly) {
      return { path: doc.path, action: 'skip-read-only', reason: 'opened read-only' };
    }
    return { path: doc.path, action: 'save', reason: 'unsaved changes' };
  });
  return {
    entries,
    toSave: entries.filter((entry) => entry.action === 'save').map((entry) => entry.path),
    blockedReadOnly: entries
      .filter((entry) => entry.action === 'skip-read-only')
      .map((entry) => entry.path),
  };
}
