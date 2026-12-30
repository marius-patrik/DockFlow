import type { SnapshotOptions } from '@dockflow/client/lib/video-snapshot';

export interface SnapshotRequest {
  options?: Partial<SnapshotOptions>;
  /** Active subtitle stream index to burn when includeSubtitles. */
  subtitleIndex?: number | null;
}

export interface SnapshotResult {
  name: string;
  fileName: string;
  positionSec: number;
  format: SnapshotOptions['format'];
  width: number | null;
  height: number | null;
  bytes: number;
  savedPath: string | null;
}
