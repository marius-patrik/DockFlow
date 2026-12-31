import { type Board, padPosition, type Track } from '../board';
import { cleanupReport } from './cleanup-report';
import type { CleanupReport } from './diff-pair-types';
import { dist } from './dist';
import { healTracks } from './heal-tracks';
import type { Point } from './routing-types';
import { samePoint } from './same-point';

export function cleanupBoard(board: Board): { board: Board; report: CleanupReport } {
  const report = cleanupReport(board);
  const healed = healTracks(board).board;
  const padPoints: Point[] = [];
  for (const fp of healed.footprints)
    for (const pad of fp.pads) padPoints.push(padPosition(fp, pad));
  const touches = (point: Point, self: Track) =>
    padPoints.some((pad) => dist(pad, point) < 0.5) ||
    healed.vias.some((via) => via.netId === self.netId && samePoint([via.x, via.y], point, 0.01)) ||
    healed.tracks.some(
      (track) =>
        track.uuid !== self.uuid &&
        track.netId === self.netId &&
        (samePoint(track.start, point, 0.01) || samePoint(track.end, point, 0.01)),
    );
  const tracks = healed.tracks.filter(
    (track) => touches(track.start, track) || touches(track.end, track),
  );
  const vias = healed.vias.filter((via) =>
    tracks.some(
      (track) =>
        track.netId === via.netId &&
        (samePoint(track.start, [via.x, via.y], 0.01) ||
          samePoint(track.end, [via.x, via.y], 0.01)),
    ),
  );
  return { board: { ...healed, tracks, vias }, report };
}
