import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { assertRestorableTarget } from './assert-restorable-target';
import { BackupError, type DbTarget, type RestorePlan } from './backup-core';
import { resolvePgBinary } from './resolve-pg-binary';
import { sha256File } from './sha256-file';
import { validateManifest } from './validate-manifest';
import { verifyDumpArchive } from './verify-dump-archive';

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
