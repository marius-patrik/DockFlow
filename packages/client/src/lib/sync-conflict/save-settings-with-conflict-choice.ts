import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { isConflictError } from '@/lib/save-queue/save-with-conflict-retry';
import { diffSettingsRecords } from './diff-settings-records';
import { recordPendingSyncConflict } from './pending-sync-conflict';

export interface SettingsSaveOutcome {
  updatedAt: string;
  /** Server record version after the save (§10); null when unknown. */
  version: number | null;
  /** `already-synced`: the server already held exactly this record. */
  outcome: 'saved' | 'already-synced';
}
/**
 * Save the settings record, turning a CONFLICT into a choice instead
 * of a dead end. Previously a stale base 409'd every later save too
 * (the base only advanced on success), so settings silently stopped
 * syncing until reload and the server copy was eventually overwritten
 * unseen. Now: fetch the server copy; if it already matches, adopt
 * its base and report synced; if it genuinely differs, keep the
 * local copy in effect, record the pending conflict with the exact
 * key-level diff for the sync-status choice dialog, and rethrow so
 * the caller reports the conflict state. Neither side is overwritten
 * until the user chooses.
 */
export async function saveSettingsWithConflictChoice(
  save: (
    baseUpdatedAt: string | undefined,
    baseVersion: number | undefined,
  ) => Promise<{ updatedAt: string; version?: number | null }>,
  fetchServer: () => Promise<{
    data: Record<string, unknown> | null;
    updatedAt: string | null;
    version?: number | null;
  }>,
  local: Record<string, unknown>,
  baseUpdatedAt: string | undefined,
  baseVersion?: number | undefined,
): Promise<SettingsSaveOutcome> {
  try {
    const result = await save(baseUpdatedAt, baseVersion);
    return { updatedAt: result.updatedAt, version: result.version ?? null, outcome: 'saved' };
  } catch (error) {
    if (!isConflictError(error)) throw error;
    const server = await fetchServer().catch((error: unknown) => {
      reportCaughtError('fetch server settings after sync conflict', error);
      return null;
    });
    if (!server?.data || !server.updatedAt) throw error;
    const entries = diffSettingsRecords(local, server.data);
    if (entries.length === 0) {
      return {
        updatedAt: server.updatedAt,
        version: server.version ?? null,
        outcome: 'already-synced',
      };
    }
    recordPendingSyncConflict({
      kind: 'settings',
      local,
      server: server.data,
      serverUpdatedAt: server.updatedAt,
      serverVersion: server.version ?? null,
      entries,
    throw error;
  }
/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell closure enabling preferences components/panel extraction). Import from
 * '@dockflow/lib/sync-conflict/save-settings-with-conflict-choice' in new code. */
export * from '@dockflow/lib/sync-conflict/save-settings-with-conflict-choice';
