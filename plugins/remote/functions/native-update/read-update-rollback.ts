import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { commitCountFromVersion } from '@dockflow/lib/help/commit-count-from-version';
import {
  ROLLBACK_RECORD_KEY,
  type RollbackStorage,
  type UpdateRollbackRecord,
} from './rollback-record';

/**
 * Read and validate the persisted rollback record (TODO row 69).
 * Anything malformed reads as no record — the offer simply never
 * shows, and the next update overwrites the key.
 */
export function readUpdateRollback(
  storage: RollbackStorage = localStorage,
): UpdateRollbackRecord | null {
  let raw: string | null;
  try {
    raw = storage.getItem(ROLLBACK_RECORD_KEY);
  } catch (error) {
    ignoreCaughtError(
      'read update rollback record',
      error,
      'unreadable storage reads as no rollback offer',
    );
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    ignoreCaughtError(
      'parse update rollback record',
      error,
      'a malformed record reads as no rollback offer',
    );
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const { fromVersion, toVersion, recordedAt, offers } = parsed as Record<string, unknown>;
  if (
    typeof fromVersion !== 'string' ||
    typeof toVersion !== 'string' ||
    typeof recordedAt !== 'number' ||
    !Number.isFinite(recordedAt) ||
    typeof offers !== 'number' ||
    !Number.isInteger(offers) ||
    offers < 0
  ) {
    return null;
  }
  const from = commitCountFromVersion(fromVersion);
  const to = commitCountFromVersion(toVersion);
  if (from === null || to === null || to <= from) return null;
  return { fromVersion, toVersion, recordedAt, offers };
}
