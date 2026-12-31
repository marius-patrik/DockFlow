import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  BackupError,
  type BackupManifest,
  type CreateBackupOptions,
  type CreatedBackup,
} from './backup-core';
import { connectionEnv } from './backup-core-connection-env';
import { runOrThrow } from './backup-core-run-or-throw';
import { backupFileName } from './backup-file-name';
import { buildPgDumpArgs } from './build-pg-dump-args';
import { describeTarget } from './describe-target';
import { manifestPathFor } from './manifest-path-for';
import { pgBinaryVersion } from './pg-binary-version';
import { resolvePgBinary } from './resolve-pg-binary';
import { sha256File } from './sha256-file';
import { verifyDumpArchive } from './verify-dump-archive';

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
