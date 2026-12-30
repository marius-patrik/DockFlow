import { backfillClipboardImages } from './backfill-clipboard-images';
import { backfillNodes } from './backfill-nodes';
import { getDb } from './db';
import { user } from './db/auth-schema';
import { reconcileWorkspaceStorage } from './db/reconcile-workspace-storage';
import { runWithRlsContext } from './db/run-with-rls-context';
import { NODE_TRASH_DEFAULT_RETENTION_DAYS } from './node-trash';
import { purgeExpiredTrashedNodes } from './purge-expired-trashed-nodes';
import { registerMediaBlobs } from './register-media-blobs';
import { runBlobGc } from './run-blob-gc';
import { sweepStaleMultipartUploads } from './sweep-stale-multipart-uploads';
import { sweepExpiredIdempotencyKeys } from './sweep-expired-idempotency-keys';
import { backfillClipboardImages } from './backfill-clipboard-images';
import { reconcileWorkspaceStorage } from './db/reconcile-workspace-storage';
import { runWithRlsContext } from './db/run-with-rls-context';
import { resolveBlobStore } from './s3-blob-store';
import { sweepExpiredIdempotencyKeys } from './sweep-expired-idempotency-keys';
import { sweepStaleMultipartUploads } from './sweep-stale-multipart-uploads';

/**
 * Periodic database maintenance (DB wiring): nodes backfill for
 * existing document types, clipboard image bytes into blob storage,
 * workspace storage reconciliation (§9 quota), blob GC, the
 * idempotency expiry sweep,
 * the trashed-node retention purge (database.md §11). Each
 * job is idempotent and bounded, so overlapping ticks
 * and multiple server instances are safe; a failing job logs and
 * the next tick retries — maintenance never takes the API down.
 * Interval is env-tunable (`DOCKFLOW_DB_MAINTENANCE_MS`, default
 * hourly; `0` disables, e.g. for a dedicated maintenance host).
 *
 * RLS (database.md §15): tenant-touching jobs run per owner under
 * that owner's context (plus the audited system flag), enumerated
 * from the auth table — tenant policies admit only the owner's
 * rows under a non-owner role, so a cross-tenant scan would see
 * nothing and a system-only context never opens tenant tables.
 * Non-tenant jobs (blob GC, idempotency sweep) run on the system
 * path.
 */

interface DbMaintenanceResult {
  nodesInserted: number;
  mediaRegistered: number;
  clipboardImagesMoved: number;
  storageCorrected: number;
  blobsDeleted: number;
  multipartAborted: number;
  idempotencyDeleted: number;
  nodesPurged: number;
}

/**
 * Incomplete-multipart lifecycle (row 28): abort uploads older than
 * the grace period (default 7 days, `DOCKFLOW_MULTIPART_ABORT_DAYS`)
 * so abandoned parts do not accumulate in the bucket. Local store:
 * no-op. Returns the aborted count; failures log and retry next tick.
 */
async function runMultipartSweep(log: (message: string) => void): Promise<number> {
  try {
    const rawDays = process.env.DOCKFLOW_MULTIPART_ABORT_DAYS;
    const abortDays = rawDays === undefined ? 7 : Number.parseInt(rawDays, 10);
    if (!Number.isSafeInteger(abortDays) || abortDays <= 0) {
      console.error(
        `[db-maintenance] multipart sweep skipped: bad retention ${JSON.stringify(rawDays)}`,
      );
      return 0;
    }
    const multipart = await sweepStaleMultipartUploads(resolveBlobStore(), {
      graceMs: abortDays * 24 * 60 * 60 * 1000,
    });
    if (multipart.aborted > 0) {
      log(
        `[db-maintenance] aborted ${multipart.aborted} stale multipart uploads of ${multipart.listed} listed`,
      );
    }
    return multipart.aborted;
  } catch (error) {
    console.error('[db-maintenance] multipart sweep failed:', error);
    return 0;
  }
}

async function runDbMaintenance(
  log: (message: string) => void = (message) => console.log(message),
): Promise<DbMaintenanceResult | null> {
  const db = getDb();
  if (!db) return null;
  const result: DbMaintenanceResult = {
    nodesInserted: 0,
    mediaRegistered: 0,
    clipboardImagesMoved: 0,
    storageCorrected: 0,
    blobsDeleted: 0,
    multipartAborted: 0,
    idempotencyDeleted: 0,
    nodesPurged: 0,
  };
  const ownerIds = await db
    .select({ id: user.id })
    .from(user)
    .then((rows) => rows.map((row) => row.id))
    .catch((error: unknown) => {
      console.error('[db-maintenance] owner enumeration failed:', error);
      return [] as string[];
    });
  const asOwner = <T>(ownerId: string, run: () => Promise<T>): Promise<T> =>
    runWithRlsContext({ userId: ownerId, systemActor: true }, run);
  try {
    let scanned = 0;
    for (const ownerId of ownerIds) {
      const backfill = await asOwner(ownerId, () => backfillNodes(db, { ownerId }));
      scanned += backfill.scanned;
      result.nodesInserted += backfill.inserted;
    }
    if (result.nodesInserted > 0) {
      log(`[db-maintenance] nodes backfill inserted ${result.nodesInserted} of ${scanned}`);
    }
  } catch (error) {
    console.error('[db-maintenance] nodes backfill failed:', error);
  }
  try {
    // Registration before GC: newly catalogued media bytes carry their
    // reference before any collection pass can see them (#323).
    let music = 0;
    let video = 0;
    let missing = 0;
    for (const ownerId of ownerIds) {
      const registered = await asOwner(ownerId, () =>
        registerMediaBlobs(db, resolveBlobStore(), { ownerId }),
      );
      result.mediaRegistered += registered.registered;
      music += registered.byKind.music.registered;
      video += registered.byKind.video.registered;
      missing += registered.missing;
    }
    if (result.mediaRegistered > 0) {
      log(
        `[db-maintenance] registered ${result.mediaRegistered} media blobs ` +
          `(music ${music}, video ${video}, ${missing} missing files skipped)`,
      );
    }
  } catch (error) {
    console.error('[db-maintenance] media blob registration failed:', error);
  }
  try {
    // Before GC: legacy clipboard data URLs move into the blob
    // store and gain their GC reference in the same pass (§9).
    const moved = await backfillClipboardImages(db, resolveBlobStore());
    result.clipboardImagesMoved = moved.moved;
    if (moved.moved > 0 || moved.skipped > 0) {
      log(
        `[db-maintenance] clipboard images moved to blobs ${moved.moved}` +
          (moved.skipped > 0 ? `, ${moved.skipped} unparseable left in place` : ''),
      );
    }
  } catch (error) {
    console.error('[db-maintenance] clipboard image backfill failed:', error);
  }
  try {
    const reconciled = await reconcileWorkspaceStorage(db);
    result.storageCorrected = reconciled.corrected;
    if (reconciled.corrected > 0) {
      log(`[db-maintenance] workspace storage_bytes corrected on ${reconciled.corrected} rows`);
    }
  } catch (error) {
    console.error('[db-maintenance] workspace storage reconcile failed:', error);
  }
  try {
    const gc = await runWithRlsContext({ systemActor: true }, () =>
      runBlobGc(db, resolveBlobStore()),
    );
    result.blobsDeleted = gc.deletedRows;
    if (gc.deletedRows > 0) {
      log(`[db-maintenance] blob GC deleted ${gc.deletedRows} rows, ${gc.deletedBytes} objects`);
    }
  } catch (error) {
    console.error('[db-maintenance] blob GC failed:', error);
  }
  result.multipartAborted = await runMultipartSweep(log);
  try {
    const sweep = await runWithRlsContext({ systemActor: true }, () =>
      sweepExpiredIdempotencyKeys(db),
    );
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
      for (const ownerId of ownerIds) {
        const purge = await asOwner(ownerId, () =>
          purgeExpiredTrashedNodes(db, { retentionDays, ownerId }),
        );
        result.nodesPurged += purge.purged;
      }
      if (result.nodesPurged > 0) {
        log(`[db-maintenance] node trash purge deleted ${result.nodesPurged} expired nodes`);
      }
    }
  } catch (error) {
    console.error('[db-maintenance] node trash purge failed:', error);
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
