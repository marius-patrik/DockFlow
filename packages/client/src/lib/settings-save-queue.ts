import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';

/**
 * The one queue every server settings write sequences through
 * (Settings panel persist + shell account sync), plus the last known
 * server `updatedAt` used as the optimistic-concurrency precondition
 * (`baseUpdatedAt`). See .agents/notes/requirements/async-ownership.md.
 */
export const settingsSaveQueue = createRevisionedSaveQueue();

let serverUpdatedAt: string | null = null;

/**
 * Record the server's `updatedAt`. The precondition only ever moves
 * forward: an out-of-order response (panel persist racing shell sync)
 * must not rewind it to a stale value, or the next save either 409s
 * spuriously or, worse, passes against state it never saw. Blank and
 * unparseable values never replace a known timestamp. `null` means
 * "no information" and is ignored; use
 * `clearSettingsServerUpdatedAt` for an explicit reset.
 */
export function noteSettingsServerUpdatedAt(updatedAt: string | null): void {
  if (!updatedAt || !updatedAt.trim()) return;
  if (serverUpdatedAt) {
    const next = Date.parse(updatedAt);
    const current = Date.parse(serverUpdatedAt);
    if (!Number.isNaN(current) && (Number.isNaN(next) || next < current)) return;
  }
  serverUpdatedAt = updatedAt;
}

/**
 * Forget the precondition, e.g. on account or server switch: a
 * timestamp minted by another account/server must never gate the
 * first save against the new one. Callers on switch paths should
 * invoke this; until they do, the monotonic guard above still keeps
 * same-account races from rewinding it.
 */
export function clearSettingsServerUpdatedAt(): void {
  serverUpdatedAt = null;
}

export function settingsServerUpdatedAt(): string | null {
  return serverUpdatedAt;
}
