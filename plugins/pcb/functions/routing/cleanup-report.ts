import { type Board, padPosition, type Track } from '../board';
import type { CleanupReport } from './diff-pair-types';
import { dist } from './dist';
import { healTracks } from './heal-tracks';
import type { Point } from './routing-types';
import { samePoint } from './same-point';

/** Board cleanup counts (preview) — dangling = end touching nothing. */
export function cleanupReport(board: Board): CleanupReport {
  const padPoints: Point[] = [];
  for (const fp of board.footprints)
    for (const pad of fp.pads) padPoints.push(padPosition(fp, pad));
  const touches = (point: Point, self: Track) =>
    padPoints.some((pad) => dist(pad, point) < 0.5) ||
    board.vias.some((via) => via.netId === self.netId && samePoint([via.x, via.y], point, 0.01)) ||
    board.tracks.some(
      (track) =>
        track.uuid !== self.uuid &&
        track.netId === self.netId &&
        (samePoint(track.start, point, 0.01) || samePoint(track.end, point, 0.01)),
    );
  const dangling = board.tracks.filter(
    (track) => !touches(track.start, track) && !touches(track.end, track),
  ).length;
  const redundantVias = board.vias.filter(
    (via) =>
      !board.tracks.some(
        (track) =>
          track.netId === via.netId &&
          (samePoint(track.start, [via.x, via.y], 0.01) ||
            samePoint(track.end, [via.x, via.y], 0.01)),
      ),
  ).length;
  const healed = healTracks(board);
  return {
    zeroLengthTracks: board.tracks.filter((track) => dist(track.start, track.end) < 1e-9).length,
    duplicateTracks: healed.removed,
    danglingTracks: dangling,
    redundantVias,
    collinearMerges: healed.merged,
  };
}
