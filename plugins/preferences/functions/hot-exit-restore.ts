import { parseHotExitDraft } from './parse-hot-exit-draft';

/** Restore only a stored draft that differs from what is on disk. */
export function hotExitRestore(
  raw: unknown,
  diskContent: string,
  now: number = Date.now(),
): string | null {
  const draft = parseHotExitDraft(raw, now);
  return draft !== null && draft !== diskContent ? draft : null;
}
