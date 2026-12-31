import type { WatchPosition } from './video-pipeline';

export function mergeWatchPosition(a: WatchPosition, b: WatchPosition): WatchPosition {
  const winner =
    a.revision !== b.revision
      ? a.revision > b.revision
        ? a
        : b
      : a.updatedAtMs >= b.updatedAtMs
        ? a
        : b;
  const durationSec = winner.durationSec ?? a.durationSec ?? b.durationSec;
  const positionSec = Math.max(
    0,
    durationSec !== null ? Math.min(winner.positionSec, durationSec) : winner.positionSec,
  );
  return {
    mediaId: winner.mediaId,
    positionSec,
    durationSec,
    revision: Math.max(a.revision, b.revision),
    updatedAtMs: Math.max(a.updatedAtMs, b.updatedAtMs),
    finished: a.finished || b.finished,
  };
}
