import type { SshRunResult } from './ssh-runner';

export function isRunResult(value: unknown): value is SshRunResult {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.exitCode === 'number' &&
    typeof record.stdout === 'string' &&
    typeof record.stderr === 'string'
  );
}
