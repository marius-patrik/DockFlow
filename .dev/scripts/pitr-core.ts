export { BackupError } from './backup-core';

export interface PitrConfig {
  /** Directory holding timestamped base backups. */
  baseDir: string;
  /** WAL archive directory (`archive_command` destination). */
  walDir: string;
  retentionDays: number;
  archiveTimeoutSec: number;
  maxWalSenders: number;
  walKeepSize: string;
}

export interface BaseBackupManifest {
  kind: 'dockflow-pitr-base-backup';
  version: 1;
  label: string;
  startedAt: string;
  finishedAt: string;
  source: { host: string; port: number; user: string; database: string };
  walDir: string;
  /** First WAL segment the backup needs, from backup_label. */
  startWalFile: string | null;
  bytes: number;
}

export interface BaseBackupPlan {
  targetDir: string;
  manifestPath: string;
  label: string;
  argv: string[];
}

export type RecoveryTarget =
  | { kind: 'time'; value: string }
  | { kind: 'lsn'; value: string }
  | { kind: 'name'; value: string }
  | { kind: 'immediate' };

export interface PitrRestorePlan {
  baseBackupDir: string;
  targetDir: string;
  walDir: string;
  target: RecoveryTarget;
  recoverySettings: string;
}

export interface PitrPrunePlan {
  removeBaseBackups: string[];
  removeWalFiles: string[];
  keepBaseBackups: string[];
}

export const BASE_DIR_RE = /^base-(\d{8}T\d{6}Z)$/;

export const WAL_FILE_RE = /^[0-9A-F]{24}$/;
