import { getDb } from '@dockflow/client/db/index';
import { registerMediaBlobs } from './blob-register-media';
import { LocalBlobStore } from './blob-store';
import { runBlobGc } from './blob-upload';
import { sweepExpiredIdempotencyKeys } from './idempotency';
import { NODE_TRASH_DEFAULT_RETENTION_DAYS, purgeExpiredTrashedNodes } from './node-trash';
import { backfillNodes } from './nodes-backfill';
import { relayOutboxToSubscribers } from './outbox-relay';

/**
 * Periodic database maintenance (DB wiring): nodes backfill for
 * existing document types, blob GC, the idempotency expiry sweep,
 * the trashed-node retention purge (database.md §11) and the outbox
 * relay backstop (§22; the NOTIFY listener is the fast path). Each
 * job is idempotent and bounded, so overlapping ticks
 * and multiple server instances are safe; a failing job logs and
 * the next tick retries — maintenance never takes the API down.
 * Interval is env-tunable (`DOCKFLOW_DB_MAINTENANCE_MS`, default
 * hourly; `0` disables, e.g. for a dedicated maintenance host).
 */

interface DbMaintenanceResult {
  nodesInserted: number;
  mediaRegistered: number;
  blobsDeleted: number;
  idempotencyDeleted: number;
  nodesPurged: number;
  outboxDelivered: number;
}

async function runDbMaintenance(
  log: (message: string) => void = (message) => console.log(message),
): Promise<DbMaintenanceResult | null> {
  const db = getDb();
  if (!db) return null;
  const result: DbMaintenanceResult = {
    nodesInserted: 0,
    mediaRegistered: 0,
    blobsDeleted: 0,
    idempotencyDeleted: 0,
    nodesPurged: 0,
    outboxDelivered: 0,
  };
  try {
    const backfill = await backfillNodes(db);
    result.nodesInserted = backfill.inserted;
    if (backfill.inserted > 0) {
      log(`[db-maintenance] nodes backfill inserted ${backfill.inserted} of ${backfill.scanned}`);
    }
  } catch (error) {
    console.error('[db-maintenance] nodes backfill failed:', error);
  }
  try {
    // Registration before GC: newly catalogued media bytes carry their
    // reference before any collection pass can see them (#323).
    const registered = await registerMediaBlobs(db, new LocalBlobStore());
    result.mediaRegistered = registered.registered;
    if (registered.registered > 0) {
      log(
        `[db-maintenance] registered ${registered.registered} media blobs ` +
          `(music ${registered.byKind.music.registered}, video ${registered.byKind.video.registered}, ` +
          `${registered.missing} missing files skipped)`,
      );
    }
  } catch (error) {
    console.error('[db-maintenance] media blob registration failed:', error);
  }
  try {
    const gc = await runBlobGc(db, new LocalBlobStore());
    result.blobsDeleted = gc.deletedRows;
    if (gc.deletedRows > 0) {
      log(`[db-maintenance] blob GC deleted ${gc.deletedRows} rows, ${gc.deletedBytes} objects`);
    }
  } catch (error) {
    console.error('[db-maintenance] blob GC failed:', error);
  }
  try {
    const sweep = await sweepExpiredIdempotencyKeys(db);
    result.idempotencyDeleted = sweep.deleted;
    if (sweep.deleted > 0) {
      log(`[db-maintenance] idempotency sweep deleted ${sweep.deleted} expired keys`);
    }
  } catch (error) {
    console.error('[db-maintenance] idempotency sweep failed:', error);
  }
  try {
    // Fail-closed: an unparsable retention never purges anything.
    const rawRetention = process.env.DOCKFLOW_NODE_TRASH_RETENTION_DAYS;
    const retentionDays =
      rawRetention === undefined
        ? NODE_TRASH_DEFAULT_RETENTION_DAYS
        : Number.parseInt(rawRetention, 10);
    if (!Number.isSafeInteger(retentionDays) || retentionDays <= 0) {
      console.error(
        `[db-maintenance] node trash purge skipped: bad retention ${JSON.stringify(rawRetention)}`,
      );
    } else {
      const purge = await purgeExpiredTrashedNodes(db, { retentionDays });
      result.nodesPurged = purge.purged;
      if (purge.purged > 0) {
        log(`[db-maintenance] node trash purge deleted ${purge.purged} expired nodes`);
      }
    }
  } catch (error) {
    console.error('[db-maintenance] node trash purge failed:', error);
  }
  try {
    const relay = await relayOutboxToSubscribers(db);
    result.outboxDelivered = relay.delivered;
    if (relay.delivered > 0 || relay.failed > 0) {
      log(
        `[db-maintenance] outbox relay delivered ${relay.delivered}, failed ${relay.failed}`,
      );
    }
  } catch (error) {
    console.error('[db-maintenance] outbox relay failed:', error);
  }
  return result;
}

export function startDbMaintenance(): ReturnType<typeof setInterval> | null {
  const raw = process.env.DOCKFLOW_DB_MAINTENANCE_MS;
  const intervalMs = raw === undefined ? 60 * 60 * 1000 : Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(intervalMs) || intervalMs <= 0) return null;
  // First pass shortly after boot (backfill lands without waiting an
  // hour), then on the interval. unref: maintenance never keeps the
  // process alive on its own.
  const first = setTimeout(() => void runDbMaintenance(), 30_000);
  first.unref?.();
  const timer = setInterval(() => void runDbMaintenance(), intervalMs);
  timer.unref?.();
  return timer;
}
