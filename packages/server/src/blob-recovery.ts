import { BLOB_GC_GRACE_MS } from './blob-store';
import { isSha256 } from './is-sha256';

/**
 * Object-storage recovery consistency (database.md §18, row 39).
 *
 * The blob catalogue in Postgres and the bytes in object storage are
 * two systems with no shared transaction, so recovery consistency is
 * a discipline, not a snapshot: content-addressed keys are immutable,
 * deletes are grace-period GC only (never hard-delete quickly), and
 * the bucket keeps version history at least as long as the GC grace
 * so a database restored to any point inside the PITR window still
 * finds every blob it references. This module renders the bucket
 * configuration that enforces that (versioning, lifecycle,
 * replication) and reconciles catalogue against store contents:
 * referenced-but-missing is broken, unreferenced past grace is a GC
 * candidate, unreferenced inside grace is kept — that asymmetry is
 * what makes DB and blob store recoverable to a consistent point.
 */

export interface S3VersioningConfig {
  Status: 'Enabled';
}

export function renderS3VersioningConfig(): S3VersioningConfig {
  return { Status: 'Enabled' };
}

export interface S3LifecycleConfig {
  Rules: {
    ID: string;
    Status: 'Enabled';
    Filter: { Prefix: string };
    NoncurrentVersionExpiration: { NoncurrentDays: number };
    AbortIncompleteMultipartUpload: { DaysAfterInitiation: number };
  }[];
}

/**
 * Lifecycle: noncurrent versions expire only after the GC grace
 * period (a shorter expiry could delete bytes a PITR-restored
 * catalogue still references — refused), incomplete multipart
 * uploads abort after a week.
 */
export function renderS3LifecycleConfig(input: {
  keyPrefix?: string | undefined;
  noncurrentVersionDays?: number | undefined;
  graceMs?: number | undefined;
}): S3LifecycleConfig {
  const graceMs = input.graceMs ?? BLOB_GC_GRACE_MS;
  const graceDays = Math.ceil(graceMs / 86_400_000);
  const noncurrentDays = input.noncurrentVersionDays ?? Math.max(graceDays, 30);
  if (!Number.isInteger(noncurrentDays) || noncurrentDays < graceDays) {
    throw new Error(
      `noncurrent version expiry ${noncurrentDays}d is shorter than the blob GC grace ` +
        `${graceDays}d; a restored catalogue could reference expired bytes`,
    );
  }
  return {
    Rules: [
      {
        ID: 'dockflow-blob-recovery',
        Status: 'Enabled',
        Filter: { Prefix: input.keyPrefix ?? '' },
        NoncurrentVersionExpiration: { NoncurrentDays: noncurrentDays },
        AbortIncompleteMultipartUpload: { DaysAfterInitiation: 7 },
      },
    ],
  };
}

export interface S3ReplicationConfig {
  Role: string;
  Rules: {
    ID: string;
    Status: 'Enabled';
    Priority: number;
    DeleteMarkerReplication: { Status: 'Disabled' };
    Filter: { Prefix: string };
    Destination: { Bucket: string; StorageClass: string };
  }[];
}

/**
 * Cross-region replication rule. Delete markers do not replicate:
 * a delete in the primary must never erase the recovery copy inside
 * the grace window. Versioning must be enabled on both buckets
 * (renderS3VersioningConfig) before S3 accepts this.
 */
export function renderS3ReplicationConfig(input: {
  roleArn: string;
  destinationBucketArn: string;
  keyPrefix?: string | undefined;
  storageClass?: string | undefined;
}): S3ReplicationConfig {
  if (!/^arn:aws[a-z-]*:iam::\d{12}:role\/.+/.test(input.roleArn)) {
    throw new Error('replication role must be an IAM role ARN');
  }
  if (!/^arn:aws[a-z-]*:s3:::[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(input.destinationBucketArn)) {
    throw new Error('replication destination must be an S3 bucket ARN');
  }
  return {
    Role: input.roleArn,
    Rules: [
      {
        ID: 'dockflow-blob-replication',
        Status: 'Enabled',
        Priority: 1,
        DeleteMarkerReplication: { Status: 'Disabled' },
        Filter: { Prefix: input.keyPrefix ?? '' },
        Destination: {
          Bucket: input.destinationBucketArn,
          StorageClass: input.storageClass ?? 'STANDARD',
        },
      },
    ],
  };
}

export interface BlobStoreObject {
  sha256: string;
  /** When the object was written (store listing LastModified). */
  lastModified: Date;
}

export interface BlobRecoveryReconciliation {
  /** Referenced by the catalogue, absent from the store: broken. */
  missingReferenced: string[];
  /** In the store, unreferenced, inside grace: keep (PITR may need it). */
  orphanWithinGrace: string[];
  /** In the store, unreferenced, past grace: GC candidates. */
  orphanPastGrace: string[];
  /** True when DB and blob store agree at this point. */
  consistent: boolean;
}

export function reconcileBlobRecovery(input: {
  referencedShas: ReadonlySet<string>;
  storeObjects: readonly BlobStoreObject[];
  now: Date;
  graceMs?: number | undefined;
}): BlobRecoveryReconciliation {
  const graceMs = input.graceMs ?? BLOB_GC_GRACE_MS;
  if (!Number.isFinite(graceMs) || graceMs < 0) throw new Error(`invalid graceMs: ${graceMs}`);
  const inStore = new Map<string, Date>();
  for (const object of input.storeObjects) {
    if (!isSha256(object.sha256))
      throw new Error(`invalid blob sha256 in store listing: ${object.sha256}`);
    inStore.set(object.sha256, object.lastModified);
  }
  const missingReferenced = [...input.referencedShas].filter((sha) => !inStore.has(sha)).sort();
  const cutoff = input.now.getTime() - graceMs;
  const orphanWithinGrace: string[] = [];
  const orphanPastGrace: string[] = [];
  for (const [sha, lastModified] of inStore) {
    if (input.referencedShas.has(sha)) continue;
    (lastModified.getTime() <= cutoff ? orphanPastGrace : orphanWithinGrace).push(sha);
  }
  orphanWithinGrace.sort();
  orphanPastGrace.sort();
  return {
    missingReferenced,
    orphanWithinGrace,
    orphanPastGrace,
    consistent: missingReferenced.length === 0,
  };
}
