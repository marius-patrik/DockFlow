// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
/**
 * Recovery promise + archive/drill health (database.md §18, rows 37-38).
 *
 * Row 37's RPO/RTO/retention promise is derived from the live PITR
 * configuration, never written as free prose that can drift from it:
 * RPO is the WAL archive interval (`archive_timeout`), the PITR window
 * is the retention window, and the off-site/encryption legs are named
 * configuration (`DOCKFLOW_PITR_OFFSITE_DIR`,
 * `DOCKFLOW_PITR_ENCRYPTION`) whose absence renders as an explicit gap
 * in the promise instead of a silent assumption. `archive_timeout = 0`
 * (archive only on segment fill) cannot promise a bounded RPO and
 * refuses.
 *
 * Row 38: `evaluateArchiveHealth` turns `pg_stat_archiver` facts into
 * alerts (failures, and a last-success older than twice the archive
 * interval — archiving that stopped succeeding is silent data loss),
 * and restore drills record a status file
 * (`DOCKFLOW_RESTORE_DRILL_STATUS`) whose staleness against the drill
 * cadence is itself an alert. Acceptance queries are the read-only
 * checks a restored database must answer before cutover.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BackupError, type PitrConfig } from './pitr-core';

export type PitrEncryption = 'none' | 'age' | 's3-sse-kms' | 'filesystem';

export interface RecoveryPolicy {
  /** Worst-case data loss window: the WAL archive interval. */
  rpoSeconds: number;
  /** Point-in-time window kept on the backup host. */
  pitrWindowDays: number;
  baseBackupCadenceDays: number;
  /** Monthly full base backups kept past the PITR window. */
  monthlyFullRetentionMonths: number;
  rtoTargetMinutes: number;
  drillCadenceDays: number;
  /** Absolute off-site copy destination, or null = named gap. */
  offsiteDir: string | null;
  encryption: PitrEncryption;
}

function boundedInt(
  value: string | undefined,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new BackupError(`${name} must be an integer in [${min}, ${max}], got: ${value}`);
  }
  return parsed;
}

export function resolveRecoveryPolicy(
  env: Record<string, string | undefined>,
  config: PitrConfig,
): RecoveryPolicy {
  if (config.archiveTimeoutSec <= 0) {
    throw new BackupError(
      'DOCKFLOW_PITR_ARCHIVE_TIMEOUT_SEC must be positive to promise a bounded RPO ' +
        '(0 archives only when a WAL segment fills)',
    );
  }
  const offsiteRaw = env.DOCKFLOW_PITR_OFFSITE_DIR?.trim();
  let offsiteDir: string | null = null;
  if (offsiteRaw) {
    if (!path.isAbsolute(offsiteRaw)) {
      throw new BackupError(
        `DOCKFLOW_PITR_OFFSITE_DIR must be an absolute path, got: ${offsiteRaw}`,
      );
    }
    offsiteDir = path.normalize(offsiteRaw);
    if (offsiteDir === config.baseDir || offsiteDir === config.walDir) {
      throw new BackupError(
        'DOCKFLOW_PITR_OFFSITE_DIR must differ from the base-backup and WAL directories ' +
          '(a copy beside the original is not off-site)',
      );
    }
  }
  const encryptionRaw = env.DOCKFLOW_PITR_ENCRYPTION?.trim().toLowerCase() || 'none';
  if (!['none', 'age', 's3-sse-kms', 'filesystem'].includes(encryptionRaw)) {
    throw new BackupError(
      `DOCKFLOW_PITR_ENCRYPTION must be none|age|s3-sse-kms|filesystem, got: ${encryptionRaw}`,
    );
  }
  return {
    rpoSeconds: config.archiveTimeoutSec,
    pitrWindowDays: config.retentionDays,
    baseBackupCadenceDays: boundedInt(
      env.DOCKFLOW_PITR_BASE_CADENCE_DAYS,
      'DOCKFLOW_PITR_BASE_CADENCE_DAYS',
      1,
      1,
      31,
    ),
    monthlyFullRetentionMonths: boundedInt(
      env.DOCKFLOW_PITR_MONTHLY_FULL_MONTHS,
      'DOCKFLOW_PITR_MONTHLY_FULL_MONTHS',
      12,
      1,
      120,
    ),
    rtoTargetMinutes: boundedInt(
      env.DOCKFLOW_RTO_TARGET_MINUTES,
      'DOCKFLOW_RTO_TARGET_MINUTES',
      240,
      1,
      10080,
    ),
    drillCadenceDays: boundedInt(
      env.DOCKFLOW_RESTORE_DRILL_CADENCE_DAYS,
      'DOCKFLOW_RESTORE_DRILL_CADENCE_DAYS',
      30,
      1,
      365,
    ),
    offsiteDir,
    encryption: encryptionRaw as PitrEncryption,
  };
}

/** The written promise, rendered from configuration so it cannot drift. */
export function renderRecoveryPromise(policy: RecoveryPolicy): string {
  const gaps: string[] = [];
  if (policy.offsiteDir === null)
    gaps.push('off-site copy not configured (DOCKFLOW_PITR_OFFSITE_DIR)');
  if (policy.encryption === 'none')
    gaps.push('backup encryption not configured (DOCKFLOW_PITR_ENCRYPTION)');
  return [
    '# Dockflow recovery promise (database.md §18)',
    '',
    `- RPO: ${policy.rpoSeconds}s of writes (WAL archive interval; physical base backups + continuous WAL archiving, pg_dump is logical/per-tenant export only)`,
    `- PITR window: any point in the last ${policy.pitrWindowDays} day(s)`,
    `- Base backups: every ${policy.baseBackupCadenceDays} day(s); monthly fulls kept ${policy.monthlyFullRetentionMonths} month(s)`,
    `- RTO target: service restored within ${policy.rtoTargetMinutes} minute(s) of starting recovery on a healthy host`,
    `- Restore drills: every ${policy.drillCadenceDays} day(s) to an isolated target with acceptance queries; last successful drill date is recorded and staleness alerts`,
    `- Off-site immutable copy: ${policy.offsiteDir ?? 'NOT CONFIGURED'}`,
    `- Encryption at rest: ${policy.encryption}`,
    ...(gaps.length > 0 ? ['', `Open gaps: ${gaps.join('; ')}.`] : []),
    '',
  ].join('\n');
}

export interface ArchiveHealth {
  archivedCount: number;
  failedCount: number;
  lastSuccessAgeSeconds: number | null;
  lastFailureAgeSeconds: number | null;
}

/** pg_stat_archiver facts -> alerts. Stale success = archiving stopped. */
export function evaluateArchiveHealth(health: ArchiveHealth, rpoSeconds: number): string[] {
  const alerts: string[] = [];
  if (health.failedCount > 0) {
    alerts.push(
      `WAL archiving has recorded ${health.failedCount} failure(s) (pg_stat_archiver)` +
        (health.lastFailureAgeSeconds === null
          ? ''
          : `, last ${Math.round(health.lastFailureAgeSeconds)}s ago`),
    );
  }
  const staleAfter = Math.max(2 * rpoSeconds, 300);
  if (health.archivedCount > 0 && health.lastSuccessAgeSeconds === null) {
    alerts.push('WAL archiver reports archived segments but no last-success time');
  } else if (health.lastSuccessAgeSeconds !== null && health.lastSuccessAgeSeconds > staleAfter) {
    alerts.push(
      `WAL archiving last succeeded ${Math.round(health.lastSuccessAgeSeconds)}s ago ` +
        `(RPO ${rpoSeconds}s; archive_command may be failing silently)`,
    );
  }
  return alerts;
}

/** Read-only acceptance checks a restored database answers before cutover. */
export const RESTORE_ACCEPTANCE_QUERIES: readonly { name: string; sql: string }[] = [
  { name: 'database reachable', sql: 'select 1' },
  {
    name: 'core tables present',
    sql: "select count(*) from information_schema.tables where table_schema = 'public'",
  },
  { name: 'users readable', sql: 'select count(*) from "user"' },
  { name: 'workspaces readable', sql: 'select count(*) from workspaces' },
  { name: 'nodes readable', sql: 'select count(*) from nodes' },
  {
    name: 'blob catalogue readable',
    sql: 'select count(*) from blobs',
  },
  {
    name: 'no dangling node parents',
    sql: 'select count(*) from nodes child left join nodes parent on parent.id = child.parent_id where child.parent_id is not null and parent.id is null',
  },
];

export interface RestoreDrillStatus {
  kind: 'dockflow-restore-drill';
  version: 1;
  drill: 'backup' | 'pitr';
  ok: boolean;
  finishedAt: string;
  detail: string;
}

export function buildDrillStatus(input: {
  drill: 'backup' | 'pitr';
  ok: boolean;
  detail: string;
  now?: Date | undefined;
}): RestoreDrillStatus {
  return {
    kind: 'dockflow-restore-drill',
    version: 1,
    drill: input.drill,
    ok: input.ok,
    finishedAt: (input.now ?? new Date()).toISOString(),
    detail: input.detail.slice(0, 500),
  };
}

export function parseDrillStatus(text: string): RestoreDrillStatus {
  const parsed = JSON.parse(text) as Partial<RestoreDrillStatus>;
  if (
    parsed.kind !== 'dockflow-restore-drill' ||
    parsed.version !== 1 ||
    (parsed.drill !== 'backup' && parsed.drill !== 'pitr') ||
    typeof parsed.ok !== 'boolean' ||
    typeof parsed.finishedAt !== 'string' ||
    Number.isNaN(Date.parse(parsed.finishedAt))
  ) {
    throw new BackupError('restore drill status file is not a dockflow-restore-drill v1 record');
  }
  return {
    kind: 'dockflow-restore-drill',
    version: 1,
    drill: parsed.drill,
    ok: parsed.ok,
    finishedAt: parsed.finishedAt,
    detail: typeof parsed.detail === 'string' ? parsed.detail : '',
  };
}

/** Atomic status write (temp + rename); a crash never truncates the record. */
export function writeDrillStatus(filePath: string, status: RestoreDrillStatus): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(status, null, 2)}\n`);
  renameSync(tmp, filePath);
}

export function readDrillStatus(filePath: string): RestoreDrillStatus | null {
  if (!existsSync(filePath)) return null;
  return parseDrillStatus(readFileSync(filePath, 'utf8'));
}

/** Missing, failed, or stale drill = alert; the date is the evidence. */
export function evaluateDrillStatus(
  status: RestoreDrillStatus | null,
  policy: Pick<RecoveryPolicy, 'drillCadenceDays'>,
  now: Date = new Date(),
): string[] {
  if (status === null) {
    return ['no restore drill has been recorded (DOCKFLOW_RESTORE_DRILL_STATUS)'];
  }
  const alerts: string[] = [];
  if (!status.ok)
    alerts.push(
      `last restore drill (${status.drill}) FAILED at ${status.finishedAt}: ${status.detail}`,
    );
  const ageDays = (now.getTime() - Date.parse(status.finishedAt)) / 86_400_000;
  if (ageDays > policy.drillCadenceDays) {
    alerts.push(
      `last successful restore drill was ${status.finishedAt} ` +
        `(${Math.floor(ageDays)}d ago, cadence ${policy.drillCadenceDays}d)`,
    );
  }
  return alerts;
}
