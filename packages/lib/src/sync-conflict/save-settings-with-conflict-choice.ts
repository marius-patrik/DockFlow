import { reportCaughtError } from '../caught-error/report-caught-error';
import { isConflictError } from '../save-queue/save-with-conflict-retry';
import { diffSettingsRecords } from './diff-settings-records';
import { recordPendingSyncConflict } from './pending-sync-conflict';

export interface SettingsSaveOutcome {
  updatedAt: string;
  /** Server record version after the save (§10); null when unknown. */
  version: number | null;
  /** `already-synced`: the server already held exactly this record. */
  outcome: 'saved' | 'already-synced';
}

export interface SettingsSaveResult {
  updatedAt: string;
  version?: number | null;
  conflict?: {
    data?: Record<string, unknown>;
    updatedAt: string;
    version?: number | null;
  } | null;
}

/**
 * Save the settings record, turning a stale base into a choice
 * instead of a dead end. Previously a stale base 409'd every later
 * save too (the base only advanced on success), so settings silently
 * stopped syncing until reload and the server copy was eventually
 * overwritten unseen. Now the server returns the conflict as data
 * (mirrors `saveLayoutWithConflictChoice`, no HTTP 409 in the
 * console): if the server copy already matches, adopt its base and
 * report synced; if it genuinely differs, keep the local copy in
 * effect, record the pending conflict with the exact key-level diff
 * for the sync-status choice dialog, and throw a local Error so the
 * caller reports the conflict state. Neither side is overwritten
 * until the user chooses. A thrown CONFLICT (older server) keeps
 * the fetch-the-server-copy path below.
 */
export async function saveSettingsWithConflictChoice(
  save: (
    baseUpdatedAt: string | undefined,
    baseVersion: number | undefined,
  ) => Promise<SettingsSaveResult>,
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
    if (!result.conflict)
      return { updatedAt: result.updatedAt, version: result.version ?? null, outcome: 'saved' };
    // Conflict arrives as data (no HTTP 409 in the console): same
    // choice recording as the thrown-CONFLICT path below, without
    // the extra fetch — the server copy rode along.
    const serverData = result.conflict.data ?? {};
    const entries = diffSettingsRecords(local, serverData);
    if (entries.length === 0) {
      return {
        updatedAt: result.conflict.updatedAt,
        version: result.conflict.version ?? result.version ?? null,
        outcome: 'already-synced',
      };
    }
    recordPendingSyncConflict({
      kind: 'settings',
      local,
      server: serverData,
      serverUpdatedAt: result.conflict.updatedAt,
      serverVersion: result.conflict.version ?? result.version ?? null,
      entries,
    });
    throw new Error('Settings sync conflict: server settings changed since base');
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
    });
    throw error;
  }
}
