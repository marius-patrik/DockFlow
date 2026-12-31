// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
/**
 * PITR drill (#337): proves WAL archiving + point-in-time recovery on a
 * throwaway local cluster — base backup, archived WAL, restore to a
 * target time between two writes, exact surviving row set.
 *
 *   bun .dev/scripts/pitr-drill.ts
 *
 * Toolchain: initdb/pg_ctl/postgres from $DOCKFLOW_PG_BIN_DIR, PATH, or
 * the embedded-postgres binaries in node_modules. The base backup uses
 * the low-level pg_backup_start/stop protocol (the same bytes
 * pg_basebackup produces); the restore goes through pitr-core's
 * plan/execute. No production data; temp dir deleted on success.
 */
import { spawnSync } from 'node:child_process';
import {
  chownSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { archiveCommand } from './archive-command';
import { executePitrRestore } from './execute-pitr-restore';
import { parseRecoveryTarget } from './parse-recovery-target';
import { planPitrRestore } from './plan-pitr-restore';
import { buildDrillStatus, writeDrillStatus } from './recovery-core';
import { resolvePitrConfig } from './resolve-pitr-config';

const failures: string[] = [];
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

function findBinary(name: string): string {
  const candidates: string[] = [];
  if (process.env.DOCKFLOW_PG_BIN_DIR) {
    candidates.push(path.join(process.env.DOCKFLOW_PG_BIN_DIR, name));
  }
  candidates.push(name);
  const embedded = path.join(process.cwd(), 'node_modules', '@embedded-postgres');
  if (existsSync(embedded)) {
    for (const platform of readdirSync(embedded)) {
      candidates.push(path.join(embedded, platform, 'native', 'bin', name));
    }
  }
  for (const candidate of candidates) {
    if (spawnSync(candidate, ['--version'], { encoding: 'utf8' }).status === 0) return candidate;
  }
  throw new Error(`${name} not found (looked at: ${candidates.join(', ')})`);
}

function serverCommand(binary: string, args: string[]): { cmd: string; args: string[] } {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    const user = process.env.DOCKFLOW_DRILL_USER ?? 'postgres';
    return { cmd: 'runuser', args: ['-u', user, '--', binary, ...args] };
  }
  return { cmd: binary, args };
}

function run(binary: string, args: string[], asServer = false): string {
  const { cmd, args: fullArgs } = asServer ? serverCommand(binary, args) : { cmd: binary, args };
  const result = spawnSync(cmd, fullArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new Error(
      `${path.basename(binary)} ${args[0] ?? ''} failed (exit ${result.status}):\n${(result.stderr || result.stdout || '').trim()}`,
    );
  }
  return result.stdout;
}

async function waitForArchive(walDir: string, segment: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (existsSync(path.join(walDir, segment))) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`WAL segment ${segment} was not archived into ${walDir}`);
}

async function main(): Promise<void> {
  const initdb = findBinary('initdb');
  findBinary('pg_ctl');
  console.log(`pitr drill toolchain: ${run(initdb, ['--version']).trim()}`);

  // /tmp is often a small tmpfs and home dirs are not traversable by
  // the PostgreSQL service user; /var/tmp is the drill default.
  const drillTmp =
    process.env.DOCKFLOW_DRILL_TMPDIR ?? (existsSync('/var/tmp') ? '/var/tmp' : process.cwd());
  mkdirSync(drillTmp, { recursive: true });
  const root = mkdtempSync(path.join(drillTmp, 'dockflow-pitr-drill-'));
  // PostgreSQL refuses root, and the service user often cannot traverse
  // the checkout owner's home to reach embedded binaries: stage a copy
  // inside the drill temp dir in that case.
  let pgBinDir = path.dirname(initdb);
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    const nativeDir = path.dirname(pgBinDir);
    const staged = path.join(root, 'pg-native');
    cpSync(nativeDir, staged, { recursive: true, dereference: true });
    pgBinDir = path.join(staged, 'bin');
  }
  const initdbBin = path.join(pgBinDir, 'initdb');
  const pgCtlBin = path.join(pgBinDir, 'pg_ctl');
  const dataDir = path.join(root, 'data');
  const pitrDir = path.join(root, 'pitr');
  const config = resolvePitrConfig({ DOCKFLOW_PITR_DIR: pitrDir });
  const port = 20000 + Math.floor(Math.random() * 20000);
  const restorePort = port + 1;
  let started = false;
  let restoreStarted = false;
  try {
    if (typeof process.getuid === 'function' && process.getuid() === 0) {
      const user = process.env.DOCKFLOW_DRILL_USER ?? 'postgres';
      const uid = Number(spawnSync('id', ['-u', user], { encoding: 'utf8' }).stdout.trim());
      const gid = Number(spawnSync('id', ['-g', user], { encoding: 'utf8' }).stdout.trim());
      chownSync(root, uid, gid);
      spawnSync('chown', ['-R', `${uid}:${gid}`, root]);
    }
    mkdirSync(config.walDir, { recursive: true });
    if (typeof process.getuid === 'function' && process.getuid() === 0) {
      const user = process.env.DOCKFLOW_DRILL_USER ?? 'postgres';
      const uid = Number(spawnSync('id', ['-u', user], { encoding: 'utf8' }).stdout.trim());
      const gid = Number(spawnSync('id', ['-g', user], { encoding: 'utf8' }).stdout.trim());
      chownSync(pitrDir, uid, gid);
      chownSync(config.walDir, uid, gid);
    }
    run(initdbBin, ['-D', dataDir, '-U', 'dockflow', '--auth=trust', '--no-instructions'], true);
    const settings = [
      "wal_level = 'replica'",
      "archive_mode = 'on'",
      `archive_command = '${archiveCommand(config.walDir).replaceAll("'", "''")}'`,
      'archive_timeout = 5s',
      `port = ${port}`,
      "listen_addresses = '127.0.0.1'",
      `unix_socket_directories = '${root}'`,
      '',
    ].join('\n');
    writeFileSync(path.join(dataDir, 'postgresql.auto.conf'), settings);
    run(pgCtlBin, ['-D', dataDir, '-l', path.join(root, 'postgres.log'), '-w', 'start'], true);
    started = true;

    const client = new Client({ host: '127.0.0.1', port, user: 'dockflow', database: 'postgres' });
    await client.connect();
    await client.query('create table drill_rows (id int primary key, note text not null)');
    await client.query("insert into drill_rows values (1, 'before base backup')");

    // Low-level base backup: the protocol pg_basebackup wraps.
    const baseDir = path.join(config.baseDir, 'base-drill');
    await client.query("select pg_backup_start('dockflow-pitr-drill', true)");
    cpSync(dataDir, baseDir, { recursive: true });
    const stop = await client.query('select labelfile, spcmapfile from pg_backup_stop(true)');
    writeFileSync(path.join(baseDir, 'backup_label'), stop.rows[0].labelfile);
    if (stop.rows[0].spcmapfile) {
      writeFileSync(path.join(baseDir, 'tablespace_map'), stop.rows[0].spcmapfile);
    }
    check('base backup taken with backup_label', existsSync(path.join(baseDir, 'backup_label')));

    await client.query("insert into drill_rows values (2, 'kept by PITR target')");
    const target = await client.query('select now() as t');
    const targetTime = (target.rows[0].t as Date).toISOString();
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await client.query("insert into drill_rows values (3, 'after PITR target')");
    const switched = await client.query('select pg_walfile_name(pg_switch_wal()) as f');
    await waitForArchive(config.walDir, switched.rows[0].f as string);
    const archived = readdirSync(config.walDir).filter((name) => /^[0-9A-F]{24}$/.test(name));
    check('WAL segments archived', archived.length >= 1, `${archived.length} segment(s)`);
    await client.end();
    run(pgCtlBin, ['-D', dataDir, '-m', 'fast', 'stop'], true);
    started = false;

    const restoreDir = path.join(root, 'restored');
    const plan = planPitrRestore({
      config,
      baseBackupDir: baseDir,
      targetDir: restoreDir,
      target: parseRecoveryTarget(`time:${targetTime}`),
      port: restorePort,
    });
    executePitrRestore(plan);
    // Recovery settings carry the drill's socket dir + listen address too.
    writeFileSync(
      path.join(restoreDir, 'postgresql.auto.conf'),
      `${plan.recoverySettings}listen_addresses = '127.0.0.1'\nunix_socket_directories = '${root}'\n`,
    );
    if (typeof process.getuid === 'function' && process.getuid() === 0) {
      const user = process.env.DOCKFLOW_DRILL_USER ?? 'postgres';
      const uid = Number(spawnSync('id', ['-u', user], { encoding: 'utf8' }).stdout.trim());
      const gid = Number(spawnSync('id', ['-g', user], { encoding: 'utf8' }).stdout.trim());
      spawnSync('chown', ['-R', `${uid}:${gid}`, restoreDir]);
    }
    run(
      pgCtlBin,
      ['-D', restoreDir, '-l', path.join(root, 'restore.log'), '-w', '-t', '120', 'start'],
      true,
    );
    restoreStarted = true;

    const restored = new Client({
      host: '127.0.0.1',
      port: restorePort,
      user: 'dockflow',
      database: 'postgres',
    });
    await restored.connect();
    const rows = await restored.query('select id, note from drill_rows order by id');
    await restored.end();
    check(
      'PITR restore replays to the target time exactly',
      JSON.stringify(rows.rows) ===
        JSON.stringify([
          { id: 1, note: 'before base backup' },
          { id: 2, note: 'kept by PITR target' },
        ]),
      JSON.stringify(rows.rows),
    );
  } catch (error) {
    check('pitr drill completed', false, error instanceof Error ? error.message : String(error));
    console.log(`pitr drill artifacts kept for inspection: ${root}`);
    process.exitCode = 1;
  } finally {
    if (restoreStarted) {
      try {
        run(pgCtlBin, ['-D', path.join(root, 'restored'), '-m', 'fast', 'stop'], true);
      } catch {
        /* already stopped */
      }
    }
    if (started) {
      try {
        run(pgCtlBin, ['-D', dataDir, '-m', 'immediate', 'stop'], true);
      } catch {
        /* already stopped */
      }
    }
  }
  if (failures.length > 0) {
    console.error(`pitr drill FAILED: ${failures.join('; ')}`);
    process.exit(1);
  }
  rmSync(root, { recursive: true, force: true });
  if (process.env.DOCKFLOW_RESTORE_DRILL_STATUS) {
    writeDrillStatus(
      process.env.DOCKFLOW_RESTORE_DRILL_STATUS,
      buildDrillStatus({ drill: 'pitr', ok: true, detail: 'drill ok' }),
    );
  }
  console.log('pitr drill ok: base backup -> WAL archive -> restore to target time');
}

main().catch((error) => {
  console.error(`pitr drill failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
