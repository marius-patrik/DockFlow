import type { AutosavePolicy, ProjectDocument } from './project-lifecycle';

/** Which dirty documents are due an autosave at `now` (epoch ms). */
export function autosaveDue(
  policy: AutosavePolicy,
  documents: Array<
    ProjectDocument & { lastAutosaveAt?: number | undefined; lastEditAt?: number | undefined }
  >,
  now: number,
): string[] {
  if (!policy.enabled) return [];
  return documents
    .filter((doc) => doc.dirty && !doc.readOnly)
    .filter((doc) => {
      const minutes = policy.intervalMinutes[doc.kind] ?? policy.intervalMinutes.default ?? 5;
      const since = doc.lastAutosaveAt ?? doc.lastEditAt ?? 0;
      return now - since >= minutes * 60_000;
    })
    .map((doc) => doc.path);
}
