/**
 * Backup/restore drill (#337 PITR drill slice, #341): proves the whole
 * loop on a throwaway local PostgreSQL cluster — no production data, no
 * real credentials, nothing outside a temp directory is touched.
 *
 *   bun .dev/scripts/backup-drill.ts
 *
 * Needs a matched PostgreSQL toolchain (initdb, pg_ctl, pg_dump,
 * pg_restore) on PATH or in $DOCKFLOW_PG_BIN_DIR — the same requirement
 * as production backup/restore (.dev/ops/backup.md). Registered as
 * the manual lane in .dev/scripts/smoke-registry.ts: no automated
 * runner invokes it, and hosts without client tools must fail this
 * drill loudly when an operator runs it, not skip it silently.
 *
 * Steps: init temp cluster -> seed source db (FK, jsonb, bytea,
 * timestamptz, sequence) -> backup via backup-core -> refusal cases
 * (tampered dump, same-target, missing manifest) -> dry-run plan ->
 * restore into a second database -> assert content hash + sequence
 * state match the source exactly -> stop cluster, delete temp dir.
 * On failure the temp dir is kept and its path printed.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chownSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import path from 'node:path';
import { Client } from 'pg';
import { BackupError } from './backup-core';
import { createBackup } from './create-backup';
import { executeRestore } from './execute-restore';
import { parseDbUrl } from './parse-db-url';
import { planRestore } from './plan-restore';
import { buildDrillStatus, writeDrillStatus } from './recovery-core';

const failures: string[] = [];
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}
function expectRefusal(name: string, fn: () => unknown, match: RegExp): void {
  try {
    fn();
    check(name, false, 'was not refused');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    check(name, match.test(message), message.split('\n')[0]);
  }
}

function findBinary(name: string): string {
  const dir = process.env.DOCKFLOW_PG_BIN_DIR;
  const candidates = [...(dir ? [path.join(dir, name)] : []), name];
  for (const candidate of candidates) {
    if (spawnSync(candidate, ['--version'], { encoding: 'utf8' }).status === 0) return candidate;
  }
  throw new BackupError(
    `${name} not found (looked at: ${candidates.join(', ')}); install postgresql + postgresql-client or set DOCKFLOW_PG_BIN_DIR`,
  );
}

/** PostgreSQL server binaries refuse to run as root; drop to a service user. */
function serverCommand(binary: string, args: string[]): { cmd: string; args: string[] } {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    const user = process.env.DOCKFLOW_DRILL_USER ?? 'postgres';
    const probe = spawnSync('id', ['-u', user], { encoding: 'utf8' });
    if (probe.status !== 0) {
      throw new BackupError(
        `running as root and user "${user}" does not exist; PostgreSQL refuses to run as root. ` +
          'Install the postgresql package (creates the postgres user) or set DOCKFLOW_DRILL_USER.',
      );
    }
    return { cmd: 'runuser', args: ['-u', user, '--', binary, ...args] };
  }
  return { cmd: binary, args };
}

function run(binary: string, args: string[], asServer = false): string {
  const { cmd, args: fullArgs } = asServer ? serverCommand(binary, args) : { cmd: binary, args };
  const result = spawnSync(cmd, fullArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new BackupError(
      `${path.basename(binary)} ${args[0] ?? ''} failed (exit ${result.status}):\n${(result.stderr || result.stdout || '').trim()}`,
    );
  }
  return result.stdout;
}

async function contentHash(client: Client): Promise<string> {
  const users = await client.query(
    'select id, email, profile::text as profile, created_at::text as created_at from drill_users order by id',
  );
  const events = await client.query(
    'select id, user_id, payload::text as payload, encode(blob, $1) as blob from drill_events order by id',
    ['hex'],
  );
  const seq = await client.query('select last_value::text as v from drill_counter');
  return createHash('sha256')
    .update(JSON.stringify({ users: users.rows, events: events.rows, seq: seq.rows }))
    .digest('hex');
}

async function main(): Promise<void> {
  const initdb = findBinary('initdb');
  const pgCtl = findBinary('pg_ctl');
  findBinary('pg_dump');
  findBinary('pg_restore');
  console.log(`drill toolchain: ${run(initdb, ['--version']).trim()}`);

  const root = mkdtempSync(path.join(tmpdir(), 'dockflow-backup-drill-'));
  const dataDir = path.join(root, 'data');
  const backupDir = path.join(root, 'backups');
  const port = 20000 + Math.floor(Math.random() * 20000);
  let started = false;
  try {
    if (typeof process.getuid === 'function' && process.getuid() === 0) {
      const user = process.env.DOCKFLOW_DRILL_USER ?? 'postgres';
      const uid = Number(spawnSync('id', ['-u', user], { encoding: 'utf8' }).stdout.trim());
      const gid = Number(spawnSync('id', ['-g', user], { encoding: 'utf8' }).stdout.trim());
      chownSync(root, uid, gid);
    }
    run(initdb, ['-D', dataDir, '-U', 'dockflow', '--auth=trust', '--no-instructions'], true);
    run(
      pgCtl,
      [
        '-D',
        dataDir,
        '-l',
        path.join(root, 'postgres.log'),
        '-o',
        `-p ${port} -h 127.0.0.1 -k ${root}`,
        '-w',
        'start',
      ],
      true,
    );
    started = true;

    const admin = new Client({ host: '127.0.0.1', port, user: 'dockflow', database: 'postgres' });
    await admin.connect();
    await admin.query('create database drill_source');
    await admin.query('create database drill_target');
    await admin.end();

    const source = new Client({
      host: '127.0.0.1',
      port,
      user: 'dockflow',
      database: 'drill_source',
    });
    await source.connect();
    await source.query(`
      create table drill_users (
        id bigint generated always as identity primary key,
        email text not null unique,
        profile jsonb not null default '{}'::jsonb,
        created_at timestamptz not null default now()
      );
      create table drill_events (
        id bigint generated always as identity primary key,
        user_id bigint not null references drill_users(id),
        payload jsonb not null,
        blob bytea not null
      );
      create sequence drill_counter start 100;
      insert into drill_users (email, profile) values
        ('a@example.test', '{"role":"admin","tags":["x","y"]}'),
        ('b@example.test', '{"role":"user"}');
      insert into drill_events (user_id, payload, blob) values
        (1, '{"kind":"login","n":42}', '\\xdeadbeef'),
        (2, '{"kind":"note","text":"příliš žluťoučký"}', '\\x00ff10');
      select setval('drill_counter', 12345);
    `);
    const sourceHash = await contentHash(source);
    await source.end();
    check('seeded throwaway source database', true, `port ${port}, user ${userInfo().username}`);

    const sourceTarget = parseDbUrl(
      `postgres://dockflow@127.0.0.1:${port}/drill_source`,
      'drill source',
    );
    const created = createBackup({ source: sourceTarget, outDir: backupDir });
    check(
      'backup created + verified',
      existsSync(created.dumpPath) && existsSync(created.manifestPath),
      `${created.manifest.bytes} bytes, ${created.manifest.tocEntries} TOC entries, sha256 ${created.manifest.sha256.slice(0, 12)}…`,
    );
    expectRefusal(
      'second backup in same second refuses overwrite',
      () =>
        createBackup({
          source: sourceTarget,
          outDir: backupDir,
          now: new Date(created.manifest.createdAt),
        }),
      /refusing to overwrite/,
    );

    const targetTarget = parseDbUrl(
      `postgres://dockflow@127.0.0.1:${port}/drill_target`,
      'drill target',
    );
    expectRefusal(
      'same-target restore refused',
      () =>
        planRestore({
          manifestPath: created.manifestPath,
          target: sourceTarget,
          allowSameTarget: false,
        }),
      /refusing to restore onto/,
    );
    expectRefusal(
      'missing manifest refused',
      () =>
        planRestore({
          manifestPath: path.join(backupDir, 'nope.manifest.json'),
          target: targetTarget,
          allowSameTarget: false,
        }),
      /manifest not found/,
    );

    // Tamper with a copy: checksum must catch a single flipped byte.
    const tamperDir = path.join(root, 'tampered');
    const tampered = createBackup({
      source: sourceTarget,
      outDir: tamperDir,
      now: new Date(Date.now() + 1000),
    });
    const bytes = readFileSync(tampered.dumpPath);
    const mid = Math.floor(bytes.length / 2);
    bytes[mid] = (bytes[mid] ?? 0) ^ 0xff;
    writeFileSync(tampered.dumpPath, bytes);
    expectRefusal(
      'tampered dump refused by checksum',
      () =>
        planRestore({
          manifestPath: tampered.manifestPath,
          target: targetTarget,
          allowSameTarget: false,
        }),
      /checksum mismatch|size mismatch/,
    );

    const plan = planRestore({
      manifestPath: created.manifestPath,
      target: targetTarget,
      allowSameTarget: false,
    });
    check('dry-run plan verifies (manifest, sha256, TOC, guards)', true);
    executeRestore(plan);
    check('restore executed into drill_target', true);

    const target = new Client({
      host: '127.0.0.1',
      port,
      user: 'dockflow',
      database: 'drill_target',
    });
    await target.connect();
    const targetHash = await contentHash(target);
    const fk = await target.query(
      "select count(*)::int as n from information_schema.table_constraints where constraint_type = 'FOREIGN KEY'",
    );
    await target.end();
    check('restored content hash matches source exactly', targetHash === sourceHash);
    check('foreign key restored', fk.rows[0].n >= 1, `${fk.rows[0].n} FK constraint(s)`);
  } catch (error) {
    check('drill completed', false, error instanceof Error ? error.message : String(error));
    console.log(`drill artifacts kept for inspection: ${root}`);
    if (started) {
      try {
        run(pgCtl, ['-D', dataDir, '-m', 'immediate', 'stop'], true);
      } catch {
        /* already stopped */
      }
    }
    process.exit(1);
  }
  try {
    run(pgCtl, ['-D', dataDir, '-m', 'fast', 'stop'], true);
  } catch {
    /* cluster already stopped */
  }
  rmSync(root, { recursive: true, force: true });
  if (failures.length > 0) {
    console.error(`backup drill FAILED: ${failures.join('; ')}`);
    process.exit(1);
  }
  if (process.env.DOCKFLOW_RESTORE_DRILL_STATUS) {
    writeDrillStatus(
      process.env.DOCKFLOW_RESTORE_DRILL_STATUS,
      buildDrillStatus({ drill: 'backup', ok: true, detail: 'drill ok' }),
    );
  }
  console.log('backup drill ok: backup -> verify -> restore -> identical content');
}

main().catch((error) => {
  console.error(`backup drill failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
