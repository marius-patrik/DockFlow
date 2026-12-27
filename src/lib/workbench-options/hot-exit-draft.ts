/**
 * `files.hotExit`: dirty editor drafts persist per path so reopening
 * the file (or reloading the app) restores unsaved work. Pure
 * serialisation/decision logic; EditorPanel owns localStorage I/O.
 */
export const HOT_EXIT_MAX_BYTES = 1_000_000;

export function hotExitEnabled(value: unknown): boolean {
  return value === 'onExit' || value === 'onExitAndWindowClose';
}

export function hotExitStorageKey(path: string): string {
  return `dockflow.hotExit.${path}`;
}

export function serializeHotExitDraft(content: string, now: number): string | null {
  if (content.length > HOT_EXIT_MAX_BYTES) return null;
  return JSON.stringify({ content, savedAt: now });
}

export function parseHotExitDraft(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > HOT_EXIT_MAX_BYTES + 64) return null;
  try {
    const parsed = JSON.parse(raw) as { content?: unknown };
    return typeof parsed.content === 'string' && parsed.content.length <= HOT_EXIT_MAX_BYTES
      ? parsed.content
      : null;
  } catch {
    return null;
  }
}

/** Restore only a stored draft that differs from what is on disk. */
export function hotExitRestore(raw: unknown, diskContent: string): string | null {
  const draft = parseHotExitDraft(raw);
  return draft !== null && draft !== diskContent ? draft : null;
}
