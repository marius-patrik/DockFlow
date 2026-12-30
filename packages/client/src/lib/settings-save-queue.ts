import { advanceSaveVersion } from '@/lib/save-queue/advance-save-version';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';

/**
 * The one queue every server settings write sequences through
 * (Settings panel persist + shell account sync), plus the last known
 * server `updatedAt` + record `version` used as the
 * optimistic-concurrency preconditions (`baseUpdatedAt` /
 * `baseVersion`, database.md §10). See
 * .agents/notes/requirements/async-ownership.md.
 */
export const settingsSaveQueue = createRevisionedSaveQueue();
let serverUpdatedAt: string | null = null;
let serverVersion: number | undefined;
 * Record the server's `updatedAt`. The precondition only ever moves
 * forward: an out-of-order response (panel persist racing shell sync)
 * must not rewind it to a stale value, or the next save either 409s
 * spuriously or, worse, passes against state it never saw. Blank and
 * unparseable values never replace a known timestamp. `null` means
 * "no information" and is ignored; use
 * `clearSettingsServerUpdatedAt` for an explicit reset.
export function noteSettingsServerUpdatedAt(updatedAt: string | null): void {
  if (!updatedAt || !updatedAt.trim()) return;
  if (serverUpdatedAt) {
    const next = Date.parse(updatedAt);
    const current = Date.parse(serverUpdatedAt);
    if (!Number.isNaN(current) && (Number.isNaN(next) || next < current)) return;
  }
  serverUpdatedAt = updatedAt;
}
 * Forget the precondition, e.g. on account or server switch: a
 * timestamp minted by another account/server must never gate the
 * first save against the new one. Callers on switch paths should
 * invoke this; until they do, the monotonic guard above still keeps
 * same-account races from rewinding it.
export function clearSettingsServerUpdatedAt(): void {
  serverUpdatedAt = null;
  serverVersion = undefined;
export function settingsServerUpdatedAt(): string | null {
  return serverUpdatedAt;
 * Record the server's record `version` (§10). Monotonic like the
 * timestamp precondition: an out-of-order response must not rewind
 * it, or the next save conflicts against our own write. `null` /
 * undefined (older server, no row yet) carries no information and
 * leaves the known version standing; while it is unknown, saves
 * send only the timestamp base.
export function noteSettingsServerVersion(version: number | null | undefined): void {
  serverVersion = advanceSaveVersion(serverVersion, version);
export function settingsServerVersion(): number | undefined {
  return serverVersion;
/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell closure enabling preferences components/panel extraction). Import from
 * '@dockflow/lib/settings-save-queue' in new code. */
export * from '@dockflow/lib/settings-save-queue';
