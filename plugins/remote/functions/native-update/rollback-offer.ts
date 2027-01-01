import { commitCountFromVersion } from '@dockflow/lib/help/commit-count-from-version';
import {
  ROLLBACK_MAX_OFFERS,
  ROLLBACK_WINDOW_MS,
  type UpdateRollbackRecord,
} from './rollback-record';

export interface RollbackOffer {
  fromVersion: string;
  toVersion: string;
  /** Exact previous signed release (tag carries the full version, `v0.1.4120`). */
  releaseUrl: string;
}

/**
 * Decide whether this launch offers the rollback (TODO row 69).
 * Offers only while running past the previous version (the update
 * really landed), inside the two-week window, and under the launch
 * cap. Running the previous version again — rollback taken or
 * install never landed — offers nothing.
 */
export function rollbackOffer(
  record: UpdateRollbackRecord | null,
  currentVersion: string,
  now: number = Date.now(),
): RollbackOffer | null {
  if (!record) return null;
  const from = commitCountFromVersion(record.fromVersion);
  const current = commitCountFromVersion(currentVersion);
  if (from === null || current === null || current <= from) return null;
  if (now - record.recordedAt > ROLLBACK_WINDOW_MS) return null;
  if (record.offers >= ROLLBACK_MAX_OFFERS) return null;
  return {
    fromVersion: record.fromVersion,
    toVersion: record.toVersion,
    releaseUrl: `https://github.com/marius-patrik/DockFlow/releases/tag/v${record.fromVersion}`,
  };
}
