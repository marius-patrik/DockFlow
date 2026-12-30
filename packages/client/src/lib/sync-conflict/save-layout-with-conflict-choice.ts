import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { isConflictError } from '@/lib/save-queue/save-with-conflict-retry';
import { diffSettingsRecords } from './diff-settings-records';
import { recordPendingSyncConflict } from './pending-sync-conflict';

export interface LayoutSaveOutcome {
  updatedAt: string;
  outcome: 'saved' | 'already-synced';
}

/**
 * Save the layout blob, turning a CONFLICT into a choice (UX §12).
 * Previously a stale base silently re-read the server base and
 * retried, overwriting another tab/device's layout unseen. Now: if
 * the server already holds this exact layout, adopt its base; if it
 * genuinely differs, keep the local layout in effect, record the
 * pending conflict with the top-level diff for the sync-status
 * choice dialog, and rethrow so the caller reports conflict state.
 * Neither side is overwritten until the user chooses.
 */
export interface LayoutSaveResult {
  updatedAt: string;
  conflict?: { data?: unknown; updatedAt: string } | null;
}

export async function saveLayoutWithConflictChoice(
  save: (baseUpdatedAt: string | undefined) => Promise<LayoutSaveResult>,
  fetchServer: () => Promise<{
    data: Record<string, unknown> | null;
    updatedAt: string | null;
  }>,
  local: Record<string, unknown>,
  baseUpdatedAt: string | undefined,
): Promise<LayoutSaveOutcome> {
  try {
    const result = await save(baseUpdatedAt);
    if (!result.conflict) return { updatedAt: result.updatedAt, outcome: 'saved' };
    // Conflict arrives as data (no HTTP 409 in the console): same
    // choice recording as the thrown-CONFLICT path below.
    const serverData = result.conflict.data as Record<string, unknown>;
    const entries = diffSettingsRecords(local, serverData);
    if (entries.length === 0) {
      return { updatedAt: result.conflict.updatedAt, outcome: 'already-synced' };
    }
    recordPendingSyncConflict({
      kind: 'layout',
      local,
      server: serverData,
      serverUpdatedAt: result.conflict.updatedAt,
      entries,
    });
    throw new Error('Layout sync conflict: server layout changed since base');
  } catch (error) {
    if (!isConflictError(error)) throw error;
    const server = await fetchServer().catch((error: unknown) => {
      reportCaughtError('fetch server layout after sync conflict', error);
      return null;
    });
    if (!server?.data || !server.updatedAt) throw error;
    const entries = diffSettingsRecords(local, server.data);
    if (entries.length === 0) {
      return { updatedAt: server.updatedAt, outcome: 'already-synced' };
    }
    recordPendingSyncConflict({
      kind: 'layout',
      local,
      server: server.data,
      serverUpdatedAt: server.updatedAt,
      entries,
    });
    throw error;
  }
}
