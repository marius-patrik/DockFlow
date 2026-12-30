/** Strangler shim: canonical implementation (and the one pending-conflict
 * store) lives in @dockflow/lib/sync-conflict/pending-sync-conflict.
 * Import from there in new code. */
export { recordPendingSyncConflict } from '@dockflow/lib/sync-conflict/pending-sync-conflict';
