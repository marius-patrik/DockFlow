import { ROLLBACK_RECORD_KEY, type RollbackStorage } from './rollback-record';

/**
 * Drop the rollback record (TODO row 69): the user took the rollback,
 * the install failed, or the window closed — either way the offer
 * stops. Storage injectable.
 */
export function clearUpdateRollback(storage: RollbackStorage = localStorage): void {
  try {
    storage.removeItem(ROLLBACK_RECORD_KEY);
  } catch {
    // Storage blocked; the bounded window still ends the offer.
  }
}
