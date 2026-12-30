import path from 'node:path';
import { BackupError } from './backup-core';
import type { PitrConfig } from './pitr-core';

function absoluteDir(value: string | undefined, name: string): string {
  const trimmed = value?.trim();
  if (!trimmed) throw new BackupError(`${name} is required (absolute directory)`);
  if (!path.isAbsolute(trimmed)) {
    throw new BackupError(`${name} must be an absolute path, got: ${trimmed}`);
  }
  return path.normalize(trimmed);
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

export function resolvePitrConfig(env: Record<string, string | undefined>): PitrConfig {
  const baseDir = absoluteDir(env.DOCKFLOW_PITR_DIR, 'DOCKFLOW_PITR_DIR');
  const walDir = env.DOCKFLOW_PITR_WAL_DIR?.trim()
    ? absoluteDir(env.DOCKFLOW_PITR_WAL_DIR, 'DOCKFLOW_PITR_WAL_DIR')
    : path.join(baseDir, 'wal');
  if (walDir === baseDir) {
    throw new BackupError('DOCKFLOW_PITR_WAL_DIR must differ from DOCKFLOW_PITR_DIR');
  }
  const walKeepSize = env.DOCKFLOW_PITR_WAL_KEEP_SIZE?.trim() || '1GB';
  if (!/^\d+(kB|MB|GB|TB)$/.test(walKeepSize)) {
    throw new BackupError(
      `DOCKFLOW_PITR_WAL_KEEP_SIZE must look like 512MB or 1GB, got: ${walKeepSize}`,
    );
  }
  return {
    baseDir,
    walDir,
    retentionDays: boundedInt(
      env.DOCKFLOW_PITR_RETENTION_DAYS,
      'DOCKFLOW_PITR_RETENTION_DAYS',
      14,
      1,
      3650,
    ),
    archiveTimeoutSec: boundedInt(
      env.DOCKFLOW_PITR_ARCHIVE_TIMEOUT_SEC,
      'DOCKFLOW_PITR_ARCHIVE_TIMEOUT_SEC',
      60,
      0,
      86400,
    ),
    maxWalSenders: boundedInt(
      env.DOCKFLOW_PITR_MAX_WAL_SENDERS,
      'DOCKFLOW_PITR_MAX_WAL_SENDERS',
      4,
      1,
      64,
    ),
    walKeepSize,
  };
}
