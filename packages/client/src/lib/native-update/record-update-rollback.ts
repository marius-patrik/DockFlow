import { commitCountFromVersion } from '@/lib/help/commit-count-from-version';
import {
  ROLLBACK_RECORD_KEY,
  type RollbackStorage,
  type UpdateRollbackRecord,
} from './rollback-record';

/**
 * Persist the rollback record for an update about to install
 * (TODO row 69). Only a genuine upgrade records: both versions must
 * carry a commit count and the target must be newer, so a reinstall
 * or downgrade never arms a bogus offer. Storage injectable.
 */
export function recordUpdateRollback(
  fromVersion: string,
  toVersion: string,
  storage: RollbackStorage = localStorage,
  now: number = Date.now(),
): UpdateRollbackRecord | null {
  const from = commitCountFromVersion(fromVersion);
  const to = commitCountFromVersion(toVersion);
  if (from === null || to === null || to <= from) return null;
  const record: UpdateRollbackRecord = {
    fromVersion,
    toVersion,
    recordedAt: now,
    offers: 0,
  };
  try {
    storage.setItem(ROLLBACK_RECORD_KEY, JSON.stringify(record));
  } catch {
    return null;
  }
  return record;
}
