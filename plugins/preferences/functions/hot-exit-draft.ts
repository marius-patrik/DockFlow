/**
 * `files.hotExit`: dirty editor drafts persist per path so reopening
 * the file (or reloading the app) restores unsaved work. Pure
 * serialisation/decision logic; EditorPanel owns localStorage I/O.
 * Keys are account-scoped (UX §12 session safety): an account switch
 * never surfaces the previous account's unsaved buffers. The legacy
 * unscoped key is removed unread on sight for the same reason.
 */
import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export const HOT_EXIT_MAX_BYTES = 1_000_000;
/** Drafts older than this are stale, not recovery. */
export const HOT_EXIT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function hotExitEnabled(value: unknown): boolean {
  return value === 'onExit' || value === 'onExitAndWindowClose';
}

export function hotExitStorageKey(path: string): string {
  return accountMirrorKey(`dockflow.hotExit.${path}`);
}

/** Pre-scoping key; removed unread so it cannot leak across accounts. */
export function legacyHotExitStorageKey(path: string): string {
  return `dockflow.hotExit.${path}`;
}

export function serializeHotExitDraft(content: string, now: number): string | null {
  if (content.length > HOT_EXIT_MAX_BYTES) return null;
  return JSON.stringify({ content, savedAt: now });
}

export function parseHotExitDraft(raw: unknown, now: number = Date.now()): string | null {
  if (typeof raw !== 'string' || raw.length > HOT_EXIT_MAX_BYTES + 64) return null;
  try {
    const parsed = JSON.parse(raw) as { content?: unknown; savedAt?: unknown };
    if (typeof parsed.savedAt === 'number' && now - parsed.savedAt > HOT_EXIT_MAX_AGE_MS) {
      return null;
    }
    return typeof parsed.content === 'string' && parsed.content.length <= HOT_EXIT_MAX_BYTES
      ? parsed.content
      : null;
  } catch (error) {
    ignoreCaughtError(
      'parse hot-exit draft',
      error,
      'a corrupt stored draft reads as no draft to restore',
    );
    return null;
  }
}

/** Restore only a stored draft that differs from what is on disk. */
export function hotExitRestore(
  raw: unknown,
  diskContent: string,
  now: number = Date.now(),
): string | null {
  const draft = parseHotExitDraft(raw, now);
  return draft !== null && draft !== diskContent ? draft : null;
}
