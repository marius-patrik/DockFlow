/**
 * Backup / restore core for Dockflow's PostgreSQL database (#341, #337).
 *
 * Format: `pg_dump` custom format (`-Fc`) plus a JSON manifest sidecar
 * carrying the SHA-256 of the dump, so a restore can prove it is applying
 * exactly the bytes that were backed up before it touches the target.
 *
 * Fail-closed rules (no silent fallbacks, no guessed targets):
 * - Backup requires an explicit source URL (`--source-url` or
 *   `DATABASE_URL`) and an explicit output directory (`--out` or
 *   `DOCKFLOW_BACKUP_DIR`). It never overwrites an existing backup.
 * - Restore requires an explicit target URL (`--target-url` or
 *   `RESTORE_DATABASE_URL` — deliberately not `DATABASE_URL`, so the
 *   ambient app environment cannot become the restore target by habit),
 *   an explicit `--yes`, a manifest whose checksum matches the dump, and
 *   a target that is not the database the backup was taken from
 *   (`--allow-same-target` overrides that one guard, loudly).
 * - Passwords travel only via the `PGPASSWORD` environment variable,
 *   never in argv, logs, or the manifest.
 * - Missing `pg_dump`/`pg_restore` binaries are a hard refusal with an
 *   install hint, never a degraded dump.
 *
 * CLI entry points: `.dev/scripts/backup.ts`, `.dev/scripts/restore.ts`.
 * End-to-end proof on a throwaway local cluster: `.dev/scripts/backup-drill.ts`.
 * Runbook: `.dev/ops/backup.md`.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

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

const SUPPORTED_PARAMS = new Set(['sslmode', 'connect_timeout']);

/** Parse a postgres:// URL strictly; unknown query params are refused. */
export function parseDbUrl(raw: string, label: string): DbTarget {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BackupError(`${label} is not a valid URL`);
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new BackupError(`${label} must use postgres:// or postgresql://`);
  }
  for (const key of url.searchParams.keys()) {
    if (!SUPPORTED_PARAMS.has(key)) {
      throw new BackupError(
        `${label} query parameter "${key}" is not supported (supported: sslmode, connect_timeout)`,
      );
    }
  }
  const host = decodeURIComponent(url.hostname);
  if (!host) throw new BackupError(`${label} has no host; an explicit host is required`);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!database || database.includes('/')) {
    throw new BackupError(`${label} must name exactly one database in its path`);
  }
  const user = decodeURIComponent(url.username);
  if (!user) throw new BackupError(`${label} has no user`);
  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new BackupError(`${label} has an invalid port`);
  }
  const timeoutRaw = url.searchParams.get('connect_timeout');
  const connectTimeoutSec = timeoutRaw === null ? null : Number(timeoutRaw);
  if (
    connectTimeoutSec !== null &&
    (!Number.isInteger(connectTimeoutSec) || connectTimeoutSec < 1)
  ) {
    throw new BackupError(`${label} connect_timeout must be a positive integer`);
  }
  return {
    host,
    port,
    user,
    database,
    password: url.password ? decodeURIComponent(url.password) : null,
    sslMode: url.searchParams.get('sslmode'),
    connectTimeoutSec,
  };
}

/** host:port/database — identifies a database without any credential. */
export function targetFingerprint(t: Pick<DbTarget, 'host' | 'port' | 'database'>): string {
  return `${t.host}:${t.port}/${t.database}`;
}

export function describeTarget(t: DbTarget): string {
  return `${t.user}@${targetFingerprint(t)}`;
}

const SYSTEM_DATABASES = new Set(['postgres', 'template0', 'template1']);

/** Guards that apply to any restore target, before checksum/TOC checks. */
export function assertRestorableTarget(
  target: DbTarget,
  source: Pick<DbTarget, 'host' | 'port' | 'database'>,
  allowSameTarget: boolean,
): void {
  if (SYSTEM_DATABASES.has(target.database)) {
    throw new BackupError(
      `refusing to restore into system database "${target.database}"; create a dedicated target database first`,
    );
  }
  if (!allowSameTarget && targetFingerprint(target) === targetFingerprint(source)) {
    throw new BackupError(
      `refusing to restore onto the database this backup was taken from (${targetFingerprint(source)}); ` +
        'pass --allow-same-target only for a deliberate in-place restore',
    );
  }
}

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

const SHA256_RE = /^[0-9a-f]{64}$/;

/** Strict manifest validation; anything unexpected is a refusal. */
export function validateManifest(value: unknown): BackupManifest {
  const fail = (why: string): never => {
    throw new BackupError(`invalid backup manifest: ${why}`);
  };
  if (typeof value !== 'object' || value === null) fail('not an object');
  const m = value as Record<string, unknown>;
  if (m.version !== 1) fail(`unsupported version ${JSON.stringify(m.version)}`);
  if (m.tool !== 'dockflow-backup') fail('tool is not dockflow-backup');
  if (m.format !== 'pg_dump-custom') fail(`unsupported format ${JSON.stringify(m.format)}`);
  if (typeof m.createdAt !== 'string' || Number.isNaN(Date.parse(m.createdAt))) {
    fail('createdAt is not an ISO timestamp');
  }
  if (typeof m.file !== 'string' || !m.file || path.basename(m.file) !== m.file) {
    fail('file must be a plain file name next to the manifest');
  }
  if (typeof m.bytes !== 'number' || !Number.isInteger(m.bytes) || m.bytes <= 0) {
    fail('bytes must be a positive integer');
  }
  if (typeof m.sha256 !== 'string' || !SHA256_RE.test(m.sha256)) {
    fail('sha256 must be 64 lowercase hex characters');
  }
  if (typeof m.source !== 'object' || m.source === null) fail('source missing');
  const source = m.source as Record<string, unknown>;
  for (const key of ['host', 'user', 'database'] as const) {
    if (typeof source[key] !== 'string' || !source[key]) fail(`source.${key} missing`);
  }
  if (typeof source.port !== 'number' || !Number.isInteger(source.port)) {
    fail('source.port must be an integer');
  }
  if (typeof m.pgDumpVersion !== 'string' || !m.pgDumpVersion) fail('pgDumpVersion missing');
  if (typeof m.tocEntries !== 'number' || !Number.isInteger(m.tocEntries) || m.tocEntries <= 0) {
    fail('tocEntries must be a positive integer');
  }
  return m as unknown as BackupManifest;
}

export function sha256File(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** Count TOC entries in `pg_restore --list` output (non-comment lines). */
export function countTocEntries(listOutput: string): number {
  return listOutput.split('\n').filter((line) => line.trim() !== '' && !line.startsWith(';'))
    .length;
}

/** `dockflow-<db>-20261228T131900Z.dump` — sortable, UTC, no collisions by second. */
export function backupFileName(database: string, at: Date): string {
  const stamp = at.toISOString().replace(/[-:]/g, '').replace(/\..*$/, 'Z');
  const safeDb = database.replace(/[^A-Za-z0-9_-]/g, '_');
  return `dockflow-${safeDb}-${stamp}.dump`;
}

export function manifestPathFor(dumpPath: string): string {
  return `${dumpPath}.manifest.json`;
}

/**
 * Resolve a PostgreSQL client binary: explicit env override, then
 * `DOCKFLOW_PG_BIN_DIR`, then PATH. Missing binary = hard refusal.
 */
export function resolvePgBinary(
  name: 'pg_dump' | 'pg_restore',
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = env[name === 'pg_dump' ? 'DOCKFLOW_PG_DUMP' : 'DOCKFLOW_PG_RESTORE'];
  const candidates = [
    ...(override ? [override] : []),
    ...(env.DOCKFLOW_PG_BIN_DIR ? [path.join(env.DOCKFLOW_PG_BIN_DIR, name)] : []),
    name,
  ];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ['--version'], { encoding: 'utf8', env });
    if (probe.status === 0) return candidate;
  }
  throw new BackupError(
    `${name} not found (looked at: ${candidates.join(', ')}). ` +
      'Install the PostgreSQL client tools (e.g. postgresql-client, matching the server major version) ' +
      'or set DOCKFLOW_PG_BIN_DIR / DOCKFLOW_PG_DUMP / DOCKFLOW_PG_RESTORE. Refusing to produce an unverifiable backup.',
  );
}

export function pgBinaryVersion(binary: string): string {
  const out = spawnSync(binary, ['--version'], { encoding: 'utf8' });
  if (out.status !== 0) throw new BackupError(`${binary} --version failed`);
  return out.stdout.trim();
}

function connectionArgs(t: DbTarget): string[] {
  return ['-h', t.host, '-p', String(t.port), '-U', t.user, '-d', t.database];
}

function connectionEnv(t: DbTarget): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  // Never inherit an ambient PGPASSWORD for a different database.
  delete env.PGPASSWORD;
  if (t.password !== null) env.PGPASSWORD = t.password;
  if (t.sslMode !== null) env.PGSSLMODE = t.sslMode;
  if (t.connectTimeoutSec !== null) env.PGCONNECT_TIMEOUT = String(t.connectTimeoutSec);
  return env;
}

export function buildPgDumpArgs(source: DbTarget, outFile: string): string[] {
  return [
    '--format=custom',
    '--no-owner',
    '--no-acl',
    '--file',
    outFile,
    ...connectionArgs(source),
  ];
}

export function buildPgRestoreArgs(target: DbTarget, dumpFile: string): string[] {
  return [
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-acl',
    '--exit-on-error',
    '--single-transaction',
    ...connectionArgs(target),
    dumpFile,
  ];
}

function runOrThrow(binary: string, args: string[], env: NodeJS.ProcessEnv, what: string): string {
  const result = spawnSync(binary, args, { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new BackupError(`${what} could not start: ${result.error.message}`);
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim().split('\n').slice(-5).join('\n');
    throw new BackupError(`${what} failed (exit ${result.status})${detail ? `:\n${detail}` : ''}`);
  }
  return result.stdout;
}

/** Verify a dump parses as a pg_dump archive; returns its TOC entry count. */
export function verifyDumpArchive(pgRestore: string, dumpFile: string): number {
  const toc = countTocEntries(
    runOrThrow(pgRestore, ['--list', dumpFile], process.env, 'pg_restore --list'),
  );
  if (toc <= 0) throw new BackupError(`dump ${dumpFile} has an empty table of contents`);
  return toc;
}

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

/**
 * Create a verified backup: dump to a temp file in the target directory,
 * verify size + archive TOC, then rename into place and write the
 * manifest. Any failure removes partial output; existing backups are
 * never overwritten.
 */
export function createBackup(options: CreateBackupOptions): CreatedBackup {
  const env = options.env ?? process.env;
  const pgDump = resolvePgBinary('pg_dump', env);
  const pgRestore = resolvePgBinary('pg_restore', env);
  mkdirSync(options.outDir, { recursive: true });
  const createdAt = options.now ?? new Date();
  const file = backupFileName(options.source.database, createdAt);
  const dumpPath = path.join(options.outDir, file);
  const manifestPath = manifestPathFor(dumpPath);
  if (existsSync(dumpPath) || existsSync(manifestPath)) {
    throw new BackupError(`refusing to overwrite existing backup ${dumpPath}`);
  }
  const tmpDump = `${dumpPath}.tmp-${process.pid}`;
  const tmpManifest = `${manifestPath}.tmp-${process.pid}`;
  try {
    runOrThrow(
      pgDump,
      buildPgDumpArgs(options.source, tmpDump),
      connectionEnv(options.source),
      `pg_dump of ${describeTarget(options.source)}`,
    );
    const bytes = statSync(tmpDump).size;
    if (bytes <= 0) throw new BackupError('pg_dump produced an empty file');
    const tocEntries = verifyDumpArchive(pgRestore, tmpDump);
    const manifest: BackupManifest = {
      version: 1,
      tool: 'dockflow-backup',
      createdAt: createdAt.toISOString(),
      format: 'pg_dump-custom',
      file,
      bytes,
      sha256: sha256File(tmpDump),
      source: {
        host: options.source.host,
        port: options.source.port,
        user: options.source.user,
        database: options.source.database,
      },
      pgDumpVersion: pgBinaryVersion(pgDump),
      tocEntries,
    };
    renameSync(tmpDump, dumpPath);
    writeFileSync(tmpManifest, `${JSON.stringify(manifest, null, 2)}\n`);
    renameSync(tmpManifest, manifestPath);
    return { dumpPath, manifestPath, manifest };
  } catch (error) {
    for (const partial of [tmpDump, tmpManifest, dumpPath, manifestPath]) {
      rmSync(partial, { force: true });
    }
    throw error;
  }
}

export interface RestorePlan {
  manifest: BackupManifest;
  dumpPath: string;
  manifestPath: string;
  target: DbTarget;
}

/**
 * Load + verify everything a restore needs, without touching the target:
 * manifest shape, dump presence, byte count, SHA-256, archive TOC, and
 * the target guards. Throws BackupError on any mismatch.
 */
export function planRestore(options: {
  manifestPath: string;
  target: DbTarget;
  allowSameTarget: boolean;
  env?: NodeJS.ProcessEnv;
}): RestorePlan {
  const env = options.env ?? process.env;
  if (!existsSync(options.manifestPath)) {
    throw new BackupError(
      `manifest not found: ${options.manifestPath} (a manifest is required; ` +
        'for a dump without one, restore manually with pg_restore — see .dev/ops/backup.md)',
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(options.manifestPath, 'utf8'));
  } catch {
    throw new BackupError(`manifest ${options.manifestPath} is not valid JSON`);
  }
  const manifest = validateManifest(parsed);
  const dumpPath = path.join(path.dirname(options.manifestPath), manifest.file);
  if (!existsSync(dumpPath)) throw new BackupError(`dump file missing: ${dumpPath}`);
  const bytes = statSync(dumpPath).size;
  if (bytes !== manifest.bytes) {
    throw new BackupError(
      `dump size mismatch: manifest says ${manifest.bytes} bytes, file has ${bytes}; refusing to restore`,
    );
  }
  const sha256 = sha256File(dumpPath);
  if (sha256 !== manifest.sha256) {
    throw new BackupError(
      `dump checksum mismatch: manifest ${manifest.sha256}, file ${sha256}; refusing to restore corrupted or tampered backup`,
    );
  }
  assertRestorableTarget(options.target, manifest.source, options.allowSameTarget);
  const pgRestore = resolvePgBinary('pg_restore', env);
  const tocEntries = verifyDumpArchive(pgRestore, dumpPath);
  if (tocEntries !== manifest.tocEntries) {
    throw new BackupError(
      `dump TOC mismatch: manifest says ${manifest.tocEntries} entries, archive has ${tocEntries}; refusing to restore`,
    );
  }
  return { manifest, dumpPath, manifestPath: options.manifestPath, target: options.target };
}

/** Execute a verified restore plan. Callers gate this behind `--yes`. */
export function executeRestore(plan: RestorePlan, env: NodeJS.ProcessEnv = process.env): void {
  const pgRestore = resolvePgBinary('pg_restore', env);
  runOrThrow(
    pgRestore,
    buildPgRestoreArgs(plan.target, plan.dumpPath),
    connectionEnv(plan.target),
    `pg_restore into ${describeTarget(plan.target)}`,
  );
}

/** Minimal `--flag value` / `--flag` parser shared by both CLIs. */
export function parseFlags(
  argv: string[],
  spec: Record<string, 'value' | 'boolean'>,
): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith('--')) throw new BackupError(`unexpected argument: ${arg}`);
    const name = arg.slice(2);
    const kind = spec[name];
    if (!kind) throw new BackupError(`unknown flag --${name}`);
    if (kind === 'boolean') {
      out[name] = true;
    } else {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new BackupError(`--${name} requires a value`);
      }
      out[name] = value;
      i++;
    }
  }
  return out;
}
