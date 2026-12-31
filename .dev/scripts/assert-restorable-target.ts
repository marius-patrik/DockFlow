import { BackupError, type DbTarget, SYSTEM_DATABASES } from './backup-core';
import { targetFingerprint } from './target-fingerprint';

/** Guards that apply to any restore target, before checksum/TOC checks. */
export function assertRestorableTarget(
  target: DbTarget,
  source: Pick<DbTarget, 'host' | 'port' | 'database'>,
  allowSameTarget: boolean,
): void {
  if (SYSTEM_DATABASES.has(target.database)) {
    throw new BackupError(
      `refusing to restore into system database "${target.database}"; create a dedicated target database first`,
    );
  }
  if (!allowSameTarget && targetFingerprint(target) === targetFingerprint(source)) {
    throw new BackupError(
      `refusing to restore onto the database this backup was taken from (${targetFingerprint(source)}); ` +
        'pass --allow-same-target only for a deliberate in-place restore',
    );
  }
}
