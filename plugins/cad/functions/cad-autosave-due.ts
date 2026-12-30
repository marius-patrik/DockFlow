import type { CadDocumentMeta } from '../cad-types';

/** Whether an autosave/recovery snapshot is due. */
export function cadAutosaveDue(
  meta: CadDocumentMeta,
  lastSavedAtMs: number | null,
  nowMs: number,
  dirty: boolean,
): boolean {
  if (!dirty || !meta.autosave.enabled) return false;
  if (lastSavedAtMs === null) return true;
  return nowMs - lastSavedAtMs >= meta.autosave.intervalMinutes * 60_000;
}
