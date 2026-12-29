// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
/**
 * WAL archiving + point-in-time recovery (PITR) core (#337, TODO row 41).
 *
 * Production backup is a physical base backup plus continuous WAL
 * archiving; `pg_dump` (backup-core.ts) stays the logical/per-tenant
 * export. This module is the configurable mechanism:
 *
 * - `resolvePitrConfig` — every path/knob from the environment
 *   (`DOCKFLOW_PITR_DIR`, `DOCKFLOW_PITR_WAL_DIR`,
 *   `DOCKFLOW_PITR_RETENTION_DAYS`, `DOCKFLOW_PITR_ARCHIVE_TIMEOUT_SEC`,
 *   `DOCKFLOW_PITR_MAX_WAL_SENDERS`, `DOCKFLOW_PITR_WAL_KEEP_SIZE`),
 *   validated fail-closed (absolute paths, bounded numbers).
 * - `renderPitrServerSettings` — the `postgresql.conf` fragment that
 *   turns archiving on (`archive_command` copies each WAL segment into
 *   the archive and refuses to overwrite an archived segment).
 * - `planBaseBackup` / `executeBaseBackup` — `pg_basebackup` into a
 *   timestamped directory with a JSON manifest (label, times, WAL
 *   range from `backup_label`); never overwrites.
 * - `planPitrRestore` / `executePitrRestore` — materialise a base
 *   backup into a fresh target directory plus `postgresql.auto.conf`
 *   recovery settings (`restore_command`, recovery target by
 *   time/LSN/name, `recovery_target_action = 'promote'`) and
 *   `recovery.signal`. Refuses non-empty targets and targets inside
 *   the backup/archive trees.
 * - `planPitrPrune` — retention: base backups older than the window
 *   (never the newest) and WAL segments older than the oldest kept
 *   base backup's start.
 *
 * Passwords travel only via `PGPASSWORD`, never argv/logs/manifests.
 * CLI: `.dev/scripts/pitr.ts`. Drill: `.dev/scripts/pitr-drill.ts`.
 * Runbook: `.dev/ops/backup.md` § PITR.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { BackupError, type DbTarget } from './backup-core';

export { BackupError };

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

/** Single-quote a value for a POSIX shell command / postgresql.conf. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/**
 * archive_command: copy %p to the archive as %f, refusing to overwrite
 * an already-archived segment (a collision means archive corruption or
 * two clusters sharing one archive — fail loudly, keep the segment).
 */
export function archiveCommand(walDir: string): string {
  const dest = `${walDir}/%f`;
  return `test ! -f ${shellQuote(dest)} && cp %p ${shellQuote(dest)}`;
}

export function restoreCommand(walDir: string): string {
  return `cp ${shellQuote(`${walDir}/%f`)} %p`;
}

export function renderPitrServerSettings(config: PitrConfig): string {
  return [
    '# Dockflow PITR (#337) — generated by .dev/scripts/pitr.ts config.',
    '# Apply on the PostgreSQL server, then restart it (archive_mode and',
    '# wal_level are postmaster settings).',
    "wal_level = 'replica'",
    "archive_mode = 'on'",
    `archive_command = '${archiveCommand(config.walDir).replaceAll("'", "''")}'`,
    `archive_timeout = ${config.archiveTimeoutSec}s`,
    `max_wal_senders = ${config.maxWalSenders}`,
    `wal_keep_size = '${config.walKeepSize}'`,
    '',
  ].join('\n');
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

export function baseBackupDirName(now: Date): string {
  return `base-${now
    .toISOString()
    .replaceAll(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')}`;
}

export function planBaseBackup(input: {
  config: PitrConfig;
  source: DbTarget;
  label?: string | undefined;
  now?: Date | undefined;
  pgBasebackupBin?: string | undefined;
}): BaseBackupPlan {
  const now = input.now ?? new Date();
  const label = (input.label ?? `dockflow-${now.toISOString()}`).trim();
  if (!label || label.length > 200 || /[\0\n]/.test(label)) {
    throw new BackupError('base backup label must be 1-200 characters without newlines');
  }
  const targetDir = path.join(input.config.baseDir, baseBackupDirName(now));
  if (existsSync(targetDir)) {
    throw new BackupError(`refusing to overwrite existing base backup: ${targetDir}`);
  }
  const argv = [
    input.pgBasebackupBin ?? 'pg_basebackup',
    '-h',
    input.source.host,
    '-p',
    String(input.source.port),
    '-U',
    input.source.user,
    '-D',
    targetDir,
    '-Fp', // plain format: a data directory ready for recovery
    '-X',
    'none', // WAL comes from the archive, not streamed into the backup
    '-c',
    'fast',
    '-l',
    label,
    '--no-password',
  ];
  return { targetDir, manifestPath: `${targetDir}.manifest.json`, label, argv };
}

function dirBytes(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirBytes(full) : statSync(full).size;
  }
  return total;
}

export function parseBackupLabel(text: string): {
  startWalFile: string | null;
  label: string | null;
} {
  const wal = text.match(/^START WAL LOCATION: .*\(file ([0-9A-F]{24})\)/m);
  const label = text.match(/^LABEL: (.+)$/m);
  return { startWalFile: wal?.[1] ?? null, label: label?.[1]?.trim() ?? null };
}

export function executeBaseBackup(input: {
  config: PitrConfig;
  source: DbTarget;
  label?: string | undefined;
  now?: Date | undefined;
  pgBasebackupBin?: string | undefined;
}): BaseBackupManifest {
  const plan = planBaseBackup(input);
  mkdirSync(input.config.baseDir, { recursive: true });
  mkdirSync(input.config.walDir, { recursive: true });
  const startedAt = new Date();
  const [bin, ...args] = plan.argv;
  const result = spawnSync(bin as string, args, {
    encoding: 'utf8',
    env: {
      ...process.env,
      ...(input.source.password ? { PGPASSWORD: input.source.password } : {}),
      ...(input.source.sslMode ? { PGSSLMODE: input.source.sslMode } : {}),
    },
  });
  if (result.status !== 0) {
    rmSync(plan.targetDir, { recursive: true, force: true });
    throw new BackupError(
      `pg_basebackup failed (exit ${result.status}): ${(result.stderr || result.stdout || '').trim()}` +
        '\nInstall postgresql-client matching the server, or set DOCKFLOW_PG_BIN_DIR.',
    );
  }
  const labelPath = path.join(plan.targetDir, 'backup_label');
  if (!existsSync(labelPath)) {
    throw new BackupError(`base backup has no backup_label: ${plan.targetDir}`);
  }
  const { startWalFile } = parseBackupLabel(readFileSync(labelPath, 'utf8'));
  const manifest: BaseBackupManifest = {
    kind: 'dockflow-pitr-base-backup',
    version: 1,
    label: plan.label,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    source: {
      host: input.source.host,
      port: input.source.port,
      user: input.source.user,
      database: input.source.database,
    },
    walDir: input.config.walDir,
    startWalFile,
    bytes: dirBytes(plan.targetDir),
  };
  const tmp = `${plan.manifestPath}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, plan.manifestPath);
  return manifest;
}

export type RecoveryTarget =
  | { kind: 'time'; value: string }
  | { kind: 'lsn'; value: string }
  | { kind: 'name'; value: string }
  | { kind: 'immediate' };

export function parseRecoveryTarget(raw: string): RecoveryTarget {
  const trimmed = raw.trim();
  if (trimmed === 'immediate') return { kind: 'immediate' };
  const match = trimmed.match(/^(time|lsn|name):(.+)$/);
  if (!match) {
    throw new BackupError(
      'recovery target must be immediate, time:<ISO-8601>, lsn:<X/Y> or name:<restore point>',
    );
  }
  const [, kind, value] = match as unknown as [string, string, string];
  if (kind === 'time') {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new BackupError(`recovery target time is not a valid timestamp: ${value}`);
    }
    return { kind: 'time', value: parsed.toISOString() };
  }
  if (kind === 'lsn') {
    if (!/^[0-9A-Fa-f]{1,8}\/[0-9A-Fa-f]{1,8}$/.test(value)) {
      throw new BackupError(`recovery target LSN must look like 0/1A2B3C4, got: ${value}`);
    }
    return { kind: 'lsn', value: value.toUpperCase() };
  }
  if (!value.trim() || value.length > 200) {
    throw new BackupError('recovery target name must be 1-200 characters');
  }
  return { kind: 'name', value: value.trim() };
}

export function renderRecoverySettings(input: {
  walDir: string;
  target: RecoveryTarget;
  port?: number | undefined;
}): string {
  const lines = [
    '# Dockflow PITR recovery — generated by .dev/scripts/pitr.ts restore.',
    `restore_command = '${restoreCommand(input.walDir).replaceAll("'", "''")}'`,
  ];
  if (input.target.kind === 'time') {
    // PostgreSQL timestamp input wants 'YYYY-MM-DD HH:MM:SS.sss+00',
    // not ISO-8601 'T…Z'.
    const pgTime = input.target.value.replace('T', ' ').replace(/Z$/, '+00');
    lines.push(`recovery_target_time = '${pgTime}'`);
  }
  if (input.target.kind === 'lsn') lines.push(`recovery_target_lsn = '${input.target.value}'`);
  if (input.target.kind === 'name') {
    lines.push(`recovery_target_name = '${input.target.value.replaceAll("'", "''")}'`);
  }
  if (input.target.kind === 'immediate') lines.push("recovery_target = 'immediate'");
  lines.push("recovery_target_action = 'promote'");
  if (input.port !== undefined) lines.push(`port = ${input.port}`);
  lines.push('');
  return lines.join('\n');
}

export interface PitrRestorePlan {
  baseBackupDir: string;
  targetDir: string;
  walDir: string;
  target: RecoveryTarget;
  recoverySettings: string;
}

export function planPitrRestore(input: {
  config: PitrConfig;
  baseBackupDir: string;
  targetDir: string;
  target: RecoveryTarget;
  port?: number | undefined;
}): PitrRestorePlan {
  const baseBackupDir = path.resolve(input.baseBackupDir);
  const targetDir = path.resolve(input.targetDir);
  if (!existsSync(path.join(baseBackupDir, 'backup_label'))) {
    throw new BackupError(`base backup has no backup_label: ${baseBackupDir}`);
  }
  if (!existsSync(input.config.walDir)) {
    throw new BackupError(`WAL archive directory does not exist: ${input.config.walDir}`);
  }
  for (const protectedDir of [input.config.baseDir, input.config.walDir, baseBackupDir]) {
    if (targetDir === protectedDir || targetDir.startsWith(protectedDir + path.sep)) {
      throw new BackupError(
        `restore target must be outside the backup/archive trees: ${targetDir}`,
      );
    }
  }
  if (existsSync(targetDir) && readdirSync(targetDir).length > 0) {
    throw new BackupError(`restore target directory is not empty: ${targetDir}`);
  }
  if (
    input.port !== undefined &&
    (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535)
  ) {
    throw new BackupError(`restore port must be in [1, 65535], got: ${input.port}`);
  }
  return {
    baseBackupDir,
    targetDir,
    walDir: input.config.walDir,
    target: input.target,
    recoverySettings: renderRecoverySettings({
      walDir: input.config.walDir,
      target: input.target,
      port: input.port,
    }),
  };
}

/**
 * Materialise the restore: copy the base backup, drop stale runtime
 * files, write recovery settings + recovery.signal. Starting the
 * server on the target directory performs the replay and promotes.
 */
export function executePitrRestore(plan: PitrRestorePlan): { targetDir: string } {
  mkdirSync(plan.targetDir, { recursive: true });
  cpSync(plan.baseBackupDir, plan.targetDir, { recursive: true });
  // PostgreSQL requires 0700/0750 on the data directory.
  chmodSync(plan.targetDir, 0o700);
  for (const stale of [
    'postmaster.pid',
    'postmaster.opts',
    'backup_label.old',
    'tablespace_map.old',
  ]) {
    rmSync(path.join(plan.targetDir, stale), { force: true });
  }
  // WAL already inside the backup would shadow the archive; recovery
  // reads segments through restore_command.
  const pgWal = path.join(plan.targetDir, 'pg_wal');
  if (existsSync(pgWal)) {
    for (const entry of readdirSync(pgWal)) {
      if (/^[0-9A-F]{24}(\.partial)?$/.test(entry))
        rmSync(path.join(pgWal, entry), { force: true });
    }
  }
  writeFileSync(path.join(plan.targetDir, 'postgresql.auto.conf'), plan.recoverySettings, {
    mode: 0o600,
  });
  writeFileSync(path.join(plan.targetDir, 'recovery.signal'), '');
  return { targetDir: plan.targetDir };
}

export interface PitrPrunePlan {
  removeBaseBackups: string[];
  removeWalFiles: string[];
  keepBaseBackups: string[];
}

const BASE_DIR_RE = /^base-(\d{8}T\d{6}Z)$/;
const WAL_FILE_RE = /^[0-9A-F]{24}$/;

/**
 * Retention plan (pure over directory listings): base backups older
 * than the window go, except the newest always stays; WAL segments
 * older than the oldest kept backup's start segment go. Segment names
 * sort chronologically within a timeline.
 */
export function planPitrPrune(input: {
  config: PitrConfig;
  baseEntries: { name: string; startWalFile: string | null }[];
  walFiles: string[];
  now?: Date | undefined;
}): PitrPrunePlan {
  const now = input.now ?? new Date();
  const cutoff = now.getTime() - input.config.retentionDays * 24 * 60 * 60 * 1000;
  const bases = input.baseEntries
    .filter((entry) => BASE_DIR_RE.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const keep: typeof bases = [];
  const remove: typeof bases = [];
  bases.forEach((entry, index) => {
    const stamp = (entry.name.match(BASE_DIR_RE)?.[1] ?? '').replace(
      /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,
      '$1-$2-$3T$4:$5:$6Z',
    );
    const isNewest = index === bases.length - 1;
    if (isNewest || new Date(stamp).getTime() >= cutoff) keep.push(entry);
    else remove.push(entry);
  });
  const oldestKeptWal =
    keep
      .map((entry) => entry.startWalFile)
      .filter(Boolean)
      .sort()[0] ?? null;
  const removeWalFiles = oldestKeptWal
    ? input.walFiles.filter((name) => WAL_FILE_RE.test(name) && name < oldestKeptWal).sort()
    : [];
  return {
    removeBaseBackups: remove.map((entry) => path.join(input.config.baseDir, entry.name)),
    removeWalFiles: removeWalFiles.map((name) => path.join(input.config.walDir, name)),
    keepBaseBackups: keep.map((entry) => path.join(input.config.baseDir, entry.name)),
  };
}

export function readPitrPrunePlan(config: PitrConfig, now?: Date): PitrPrunePlan {
  const baseEntries = existsSync(config.baseDir)
    ? readdirSync(config.baseDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && BASE_DIR_RE.test(entry.name))
        .map((entry) => {
          const manifestPath = path.join(config.baseDir, `${entry.name}.manifest.json`);
          let startWalFile: string | null = null;
          if (existsSync(manifestPath)) {
            try {
              const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as BaseBackupManifest;
              startWalFile = manifest.startWalFile;
            } catch {
              startWalFile = null;
            }
          }
          return { name: entry.name, startWalFile };
        })
    : [];
  const walFiles = existsSync(config.walDir) ? readdirSync(config.walDir) : [];
  return planPitrPrune({ config, baseEntries, walFiles, now });
}

export function executePitrPrune(plan: PitrPrunePlan): { removed: number } {
  let removed = 0;
  for (const dir of plan.removeBaseBackups) {
    rmSync(dir, { recursive: true, force: true });
    rmSync(`${dir}.manifest.json`, { force: true });
    removed += 1;
  }
  for (const file of plan.removeWalFiles) {
    rmSync(file, { force: true });
    removed += 1;
  }
  return { removed };
}
