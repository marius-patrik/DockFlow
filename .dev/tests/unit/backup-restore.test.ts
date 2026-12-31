import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assertRestorableTarget } from '../../scripts/assert-restorable-target';
import { backupFileName } from '../../scripts/backup-file-name';
import { buildPgDumpArgs } from '../../scripts/build-pg-dump-args';
import { buildPgRestoreArgs } from '../../scripts/build-pg-restore-args';
import { countTocEntries } from '../../scripts/count-toc-entries';
import { createBackup } from '../../scripts/create-backup';
import { describeTarget } from '../../scripts/describe-target';
import { manifestPathFor } from '../../scripts/manifest-path-for';
import { parseDbUrl } from '../../scripts/parse-db-url';
import { parseFlags } from '../../scripts/parse-flags';
import { planRestore } from '../../scripts/plan-restore';
import { resolvePgBinary } from '../../scripts/resolve-pg-binary';
import { sha256File } from '../../scripts/sha256-file';
import { targetFingerprint } from '../../scripts/target-fingerprint';
import { validateManifest } from '../../scripts/validate-manifest';

const SOURCE = parseDbUrl('postgres://dockflow:s3cret@db.internal:5433/dockflow', 'source');

describe('parseDbUrl', () => {
  test('parses host, port, user, database, password, sslmode', () => {
    const t = parseDbUrl(
      'postgresql://dockflow:p%40ss@db.internal:5433/dockflow?sslmode=require&connect_timeout=5',
      'source',
    );
    expect(t).toEqual({
      host: 'db.internal',
      port: 5433,
      user: 'dockflow',
      database: 'dockflow',
      password: 'p@ss',
      sslMode: 'require',
      connectTimeoutSec: 5,
    });
  });

  test('defaults port 5432 and null password', () => {
    const t = parseDbUrl('postgres://dockflow@localhost/dockflow', 'source');
    expect(t.port).toBe(5432);
    expect(t.password).toBeNull();
  });

  test('refuses non-postgres schemes, missing host/user/database, bad ports', () => {
    for (const bad of [
      'mysql://dockflow@localhost/dockflow',
      'postgres://dockflow@/dockflow',
      'postgres://localhost/dockflow',
      'postgres://dockflow@localhost/',
      'postgres://dockflow@localhost:99999/dockflow',
      'not a url',
    ]) {
      expect(() => parseDbUrl(bad, 'source')).toThrow();
    }
  });

  test('refuses unsupported query parameters instead of ignoring them', () => {
    expect(() =>
      parseDbUrl('postgres://dockflow@localhost/dockflow?application_name=x', 'source'),
    ).toThrow(/not supported/);
  });

  test('password never appears in descriptions or fingerprints', () => {
    expect(describeTarget(SOURCE)).toBe('dockflow@db.internal:5433/dockflow');
    expect(targetFingerprint(SOURCE)).toBe('db.internal:5433/dockflow');
  });
});

describe('assertRestorableTarget', () => {
  test('refuses restoring onto the source database', () => {
    expect(() => assertRestorableTarget(SOURCE, SOURCE, false)).toThrow(/refusing to restore onto/);
  });

  test('allowSameTarget overrides only the same-target guard', () => {
    expect(() => assertRestorableTarget(SOURCE, SOURCE, true)).not.toThrow();
    const system = parseDbUrl('postgres://dockflow@db.internal:5433/postgres', 'target');
    expect(() => assertRestorableTarget(system, SOURCE, true)).toThrow(/system database/);
  });

  test('same database name on another host/port is a different target', () => {
    const other = parseDbUrl('postgres://dockflow@other.internal:5433/dockflow', 'target');
    expect(() => assertRestorableTarget(other, SOURCE, false)).not.toThrow();
  });
});

describe('manifest validation', () => {
  const valid = {
    version: 1,
    tool: 'dockflow-backup',
    createdAt: '2026-12-28T12:19:00.000Z',
    format: 'pg_dump-custom',
    file: 'dockflow-dockflow-20261228T121900Z.dump',
    bytes: 1234,
    sha256: 'a'.repeat(64),
    source: { host: 'db.internal', port: 5433, user: 'dockflow', database: 'dockflow' },
    pgDumpVersion: 'pg_dump (PostgreSQL) 17.2',
    tocEntries: 42,
  };

  test('accepts a well-formed manifest', () => {
    expect(validateManifest(valid).sha256).toBe('a'.repeat(64));
  });

  test('refuses wrong version/tool/format, bad sha, path traversal, empty toc', () => {
    for (const patch of [
      { version: 2 },
      { tool: 'other' },
      { format: 'plain-sql' },
      { sha256: 'xyz' },
      { sha256: 'A'.repeat(64) },
      { file: '../escape.dump' },
      { file: 'sub/dir.dump' },
      { bytes: 0 },
      { tocEntries: 0 },
      { createdAt: 'yesterday' },
      { source: { host: 'h', port: '5432', user: 'u', database: 'd' } },
    ]) {
      expect(() => validateManifest({ ...valid, ...patch })).toThrow(/invalid backup manifest/);
    }
  });
});

describe('arg builders', () => {
  test('pg_dump args carry no password and use custom format', () => {
    expect(buildPgDumpArgs(SOURCE, '/backups/x.dump')).toEqual([
      '--format=custom',
      '--no-owner',
      '--no-acl',
      '--file',
      '/backups/x.dump',
      '-h',
      'db.internal',
      '-p',
      '5433',
      '-U',
      'dockflow',
      '-d',
      'dockflow',
    ]);
  });

  test('pg_restore args are clean, single-transaction, exit-on-error, no password', () => {
    expect(buildPgRestoreArgs(SOURCE, '/backups/x.dump')).toEqual([
      '--clean',
      '--if-exists',
      '--no-owner',
      '--no-acl',
      '--exit-on-error',
      '--single-transaction',
      '-h',
      'db.internal',
      '-p',
      '5433',
      '-U',
      'dockflow',
      '-d',
      'dockflow',
      '/backups/x.dump',
    ]);
  });
});

describe('helpers', () => {
  test('backupFileName is UTC, sortable, sanitized', () => {
    expect(backupFileName('dockflow', new Date('2026-12-28T12:19:00Z'))).toBe(
      'dockflow-dockflow-20261228T121900Z.dump',
    );
    expect(backupFileName('weird/db name', new Date('2026-12-28T12:19:00Z'))).toBe(
      'dockflow-weird_db_name-20261228T121900Z.dump',
    );
  });

  test('countTocEntries skips comments and blanks', () => {
    const list =
      '; header\n;\n\n209; 1259 16384 TABLE public users dockflow\n210; 0 16384 TABLE DATA public users dockflow\n';
    expect(countTocEntries(list)).toBe(2);
    expect(countTocEntries('; only comments\n')).toBe(0);
  });

  test('sha256File matches node crypto', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-backup-test-'));
    const file = path.join(dir, 'x.bin');
    writeFileSync(file, 'dockflow');
    expect(sha256File(file)).toBe(createHash('sha256').update('dockflow').digest('hex'));
  });

  test('parseFlags refuses unknown flags and missing values', () => {
    expect(parseFlags(['--out', '/b', '--yes'], { out: 'value', yes: 'boolean' })).toEqual({
      out: '/b',
      yes: true,
    });
    expect(() => parseFlags(['--nope'], { out: 'value' })).toThrow(/unknown flag/);
    expect(() => parseFlags(['--out'], { out: 'value' })).toThrow(/requires a value/);
    expect(() => parseFlags(['positional'], { out: 'value' })).toThrow(/unexpected argument/);
  });
});

describe('binary resolution (fail-closed)', () => {
  const emptyEnv = Object.fromEntries([
    ['PATH', '/nonexistent'],
    ['DOCKFLOW_PG_DUMP', '/nonexistent/pg_dump'],
  ]);

  test('missing pg_dump is a hard refusal with an install hint', () => {
    expect(() => resolvePgBinary('pg_dump', emptyEnv)).toThrow(/pg_dump not found/);
    expect(() => resolvePgBinary('pg_dump', emptyEnv)).toThrow(/postgresql-client/);
  });

  test('createBackup refuses before touching the output directory', () => {
    expect(() =>
      createBackup({ source: SOURCE, outDir: '/nonexistent/backups', env: emptyEnv }),
    ).toThrow(/pg_dump not found/);
  });

  test('manifestPathFor appends the sidecar suffix', () => {
    expect(manifestPathFor('/b/x.dump')).toBe('/b/x.dump.manifest.json');
  });
});

describe('planRestore refusals (no database touched)', () => {
  const target = parseDbUrl('postgres://dockflow@db.internal:5433/dockflow_restore', 'target');

  test('missing manifest is refused with manual-restore guidance', () => {
    expect(() =>
      planRestore({ manifestPath: '/nonexistent/x.manifest.json', target, allowSameTarget: false }),
    ).toThrow(/manifest not found/);
  });

  test('checksum mismatch is refused before any target contact', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-backup-test-'));
    const dump = path.join(dir, 'dockflow-dockflow-20261228T121900Z.dump');
    writeFileSync(dump, 'not a real dump');
    const manifestPath = `${dump}.manifest.json`;
    writeFileSync(
      manifestPath,
      JSON.stringify({
        version: 1,
        tool: 'dockflow-backup',
        createdAt: '2026-12-28T12:19:00.000Z',
        format: 'pg_dump-custom',
        file: path.basename(dump),
        bytes: 15,
        sha256: 'b'.repeat(64),
        source: { host: 'db.internal', port: 5433, user: 'dockflow', database: 'dockflow' },
        pgDumpVersion: 'pg_dump (PostgreSQL) 17.2',
        tocEntries: 1,
      }),
    );
    expect(() => planRestore({ manifestPath, target, allowSameTarget: false })).toThrow(
      /checksum mismatch/,
    );
  });

  test('size mismatch is refused', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-backup-test-'));
    const dump = path.join(dir, 'x.dump');
    writeFileSync(dump, 'abc');
    const manifestPath = `${dump}.manifest.json`;
    writeFileSync(
      manifestPath,
      JSON.stringify({
        version: 1,
        tool: 'dockflow-backup',
        createdAt: '2026-12-28T12:19:00.000Z',
        format: 'pg_dump-custom',
        file: 'x.dump',
        bytes: 999,
        sha256: createHash('sha256').update('abc').digest('hex'),
        source: { host: 'db.internal', port: 5433, user: 'dockflow', database: 'dockflow' },
        pgDumpVersion: 'pg_dump (PostgreSQL) 17.2',
        tocEntries: 1,
      }),
    );
    expect(() => planRestore({ manifestPath, target, allowSameTarget: false })).toThrow(
      /size mismatch/,
    );
  });
});
