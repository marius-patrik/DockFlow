import {
  ROLLBACK_RECORD_KEY,
  type RollbackStorage,
  type UpdateRollbackRecord,
} from './rollback-record';

/**
 * Count one shown rollback offer against the launch cap
 * (TODO row 69), persisting the incremented record. Storage
 * injectable.
 */
export function markRollbackOffered(
  record: UpdateRollbackRecord,
  storage: RollbackStorage = localStorage,
): UpdateRollbackRecord {
  const next = { ...record, offers: record.offers + 1 };
  try {
    storage.setItem(ROLLBACK_RECORD_KEY, JSON.stringify(next));
  } catch {
    // Storage blocked; the in-memory count still bounds this launch.
  }
  return next;
}
