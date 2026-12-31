import { spawnSync } from 'node:child_process';
import { BackupError } from './backup-core';

export function runOrThrow(
  binary: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  what: string,
): string {
  const result = spawnSync(binary, args, { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new BackupError(`${what} could not start: ${result.error.message}`);
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim().split('\n').slice(-5).join('\n');
    throw new BackupError(`${what} failed (exit ${result.status})${detail ? `:\n${detail}` : ''}`);
  }
  return result.stdout;
}
