import { spawnSync } from 'node:child_process';
import { BackupError } from './backup-core';

export function pgBinaryVersion(binary: string): string {
  const out = spawnSync(binary, ['--version'], { encoding: 'utf8' });
  if (out.status !== 0) throw new BackupError(`${binary} --version failed`);
  return out.stdout.trim();
}
