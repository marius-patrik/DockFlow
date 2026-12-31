import { BackupError } from './backup-core';
import type { RecoveryTarget } from './pitr-core';

export function parseRecoveryTarget(raw: string): RecoveryTarget {
  const trimmed = raw.trim();
  if (trimmed === 'immediate') return { kind: 'immediate' };
  const match = trimmed.match(/^(time|lsn|name):(.+)$/);
  if (!match) {
    throw new BackupError(
      'recovery target must be immediate, time:<ISO-8601>, lsn:<X/Y> or name:<restore point>',
    );
  }
  const [, kind, value] = match as unknown as [string, string, string];
  if (kind === 'time') {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new BackupError(`recovery target time is not a valid timestamp: ${value}`);
    }
    return { kind: 'time', value: parsed.toISOString() };
  }
  if (kind === 'lsn') {
    if (!/^[0-9A-Fa-f]{1,8}\/[0-9A-Fa-f]{1,8}$/.test(value)) {
      throw new BackupError(`recovery target LSN must look like 0/1A2B3C4, got: ${value}`);
    }
    return { kind: 'lsn', value: value.toUpperCase() };
  }
  if (!value.trim() || value.length > 200) {
    throw new BackupError('recovery target name must be 1-200 characters');
  }
  return { kind: 'name', value: value.trim() };
}
