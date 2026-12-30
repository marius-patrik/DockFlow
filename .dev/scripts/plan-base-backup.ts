import { existsSync } from 'node:fs';
import path from 'node:path';
import { BackupError, type DbTarget } from './backup-core';
import { baseBackupDirName } from './base-backup-dir-name';
import type { BaseBackupPlan, PitrConfig } from './pitr-core';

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
