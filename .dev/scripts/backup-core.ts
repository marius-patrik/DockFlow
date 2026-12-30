export class BackupError extends Error {}

export interface DbTarget {
  host: string;
  port: number;
  user: string;
  database: string;
  /** Kept out of argv/logs/manifest; passed to child processes via env. */
  password: string | null;
  sslMode: string | null;
  connectTimeoutSec: number | null;
}

export const SUPPORTED_PARAMS = new Set(['sslmode', 'connect_timeout']);

export const SYSTEM_DATABASES = new Set(['postgres', 'template0', 'template1']);

export interface BackupManifest {
  version: 1;
  tool: 'dockflow-backup';
  createdAt: string;
  format: 'pg_dump-custom';
  /** Dump file name (basename only, next to the manifest). */
  file: string;
  bytes: number;
  sha256: string;
  source: { host: string; port: number; user: string; database: string };
  pgDumpVersion: string;
  tocEntries: number;
}

export const SHA256_RE = /^[0-9a-f]{64}$/;

export interface CreateBackupOptions {
  source: DbTarget;
  outDir: string;
  now?: Date;
  env?: NodeJS.ProcessEnv;
}

export interface CreatedBackup {
  dumpPath: string;
  manifestPath: string;
  manifest: BackupManifest;
}

export interface RestorePlan {
  manifest: BackupManifest;
  dumpPath: string;
  manifestPath: string;
  target: DbTarget;
}
