import type { Board, Track } from '../board';
import { collinear } from './collinear';
import { dist } from './dist';
import type { Point } from './routing-types';
import { samePoint } from './same-point';

/** Heal: drop zero-length + duplicate segments, merge collinear chains. */
export function healTracks(board: Board): { board: Board; removed: number; merged: number } {
  let removed = 0;
  const seen = new Set<string>();
  let tracks = board.tracks.filter((track) => {
    if (dist(track.start, track.end) < 1e-9) {
      removed++;
      return false;
    }
    const key = [track.start, track.end]
      .map((point) => point.map((value) => value.toFixed(4)).join(','))
      .sort()
      .join('|')
      .concat(track.layer, String(track.netId), String(track.width));
    if (seen.has(key)) {
      removed++;
      return false;
    }
    seen.add(key);
    return true;
  });
  let merged = 0;
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < tracks.length; i++) {
      for (let j = i + 1; j < tracks.length; j++) {
        const a = tracks[i] as Track;
        const b = tracks[j] as Track;
        if (a.netId !== b.netId || a.layer !== b.layer || a.width !== b.width) continue;
        const joined = collinear(a, b);
        if (!joined) continue;
        // Only merge when nothing else connects at the shared corner.
        const shared = [a.start, a.end].find(
          (point) => samePoint(point, b.start) || samePoint(point, b.end),
        ) as Point;
        const connections = tracks.filter(
          (track) =>
            track.uuid !== a.uuid &&
            track.uuid !== b.uuid &&
            (samePoint(track.start, shared) || samePoint(track.end, shared)),
        ).length;
        if (connections > 0) continue;
        tracks = [
          ...tracks.filter((track) => track.uuid !== a.uuid && track.uuid !== b.uuid),
          { ...a, start: joined.start, end: joined.end },
        ];
        merged++;
        changed = true;
        break outer;
      }
    }
  }
  return { board: { ...board, tracks }, removed, merged };
}
