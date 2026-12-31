import path from 'node:path';
import { BackupError, type BackupManifest, SHA256_RE } from './backup-core';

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
