import type { Board } from '../board';
import { dist } from './dist';
import { healTracks } from './heal-tracks';
import { routingCollisions } from './routing-collisions';
import type { Point, RoutingCollision } from './routing-types';
import { samePoint } from './same-point';

/**
 * Push-and-shove: tracks and vias (never pads) that violate clearance
 * against the candidate path are translated away from the path by exactly
 * the deficit; a pushed via carries track endpoints coincident with its
 * centre so its connections stay attached. Returns the new board plus
 * what moved; corner smoothing then merges any collinear segments the
 * shove created.
 */
export function shoveTracks(
  board: Board,
  points: Point[],
  width: number,
  layer: string,
  netId: number,
  clearanceMm: number,
): { board: Board; moved: string[]; blocked: RoutingCollision[] } {
  const collisions = routingCollisions(board, points, width, layer, netId, clearanceMm);
  const blocked = collisions.filter((collision) => collision.kind === 'pad');
  const moved: string[] = [];
  let tracks = board.tracks;
  let vias = board.vias;
  const pushedViaCentres: Point[] = [];
  const shiftAway = (mid: Point, deficit: number): Point => {
    let nearest: Point = points[0] as Point;
    let best = Number.POSITIVE_INFINITY;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1] as Point;
      const b = points[i] as Point;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const lengthSq = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((mid[0] - a[0]) * dx + (mid[1] - a[1]) * dy) / lengthSq));
      const closest: Point = [a[0] + dx * t, a[1] + dy * t];
      const d = dist(mid, closest);
      if (d < best) {
        best = d;
        nearest = closest;
      }
    }
    const away: Point = [mid[0] - nearest[0], mid[1] - nearest[1]];
    const norm = Math.hypot(away[0], away[1]);
    // Candidate passes through the centre: push perpendicular to it.
    if (norm < 1e-9) {
      const a = points[0] as Point;
      const b = points[points.length - 1] as Point;
      const length = dist(a, b) || 1;
      return [(-(b[1] - a[1]) / length) * deficit, ((b[0] - a[0]) / length) * deficit];
    }
    return [(away[0] / norm) * deficit, (away[1] / norm) * deficit];
  };
  for (const collision of collisions) {
    if (collision.kind === 'pad') continue;
    if (collision.kind === 'via') {
      const via = vias.find((entry) => entry.uuid === collision.reference);
      if (!via) continue;
      const deficit = clearanceMm - collision.clearanceMm + 0.01;
      const shift = shiftAway([via.x, via.y], deficit);
      const from: Point = [via.x, via.y];
      const to: Point = [via.x + shift[0], via.y + shift[1]];
      vias = vias.map((entry) =>
        entry.uuid === via.uuid ? { ...entry, x: to[0], y: to[1] } : entry,
      );
      tracks = tracks.map((track) => ({
        ...track,
        start: samePoint(track.start, from) ? to : track.start,
        end: samePoint(track.end, from) ? to : track.end,
      }));
      pushedViaCentres.push(to);
      moved.push(via.uuid);
      continue;
    }
    const victim = tracks.find((track) => track.uuid === collision.reference);
    // A track carried by a pushed via already moved with it; shoving it
    // again would tear the connection the via push preserved.
    if (
      victim &&
      pushedViaCentres.some(
        (centre) => samePoint(victim.start, centre) || samePoint(victim.end, centre),
      )
    )
      continue;
    const deficit = clearanceMm - collision.clearanceMm + 0.01;
    tracks = tracks.map((track) => {
      if (track.uuid !== collision.reference) return track;
      const mid: Point = [(track.start[0] + track.end[0]) / 2, (track.start[1] + track.end[1]) / 2];
      const shift = shiftAway(mid, deficit);
      moved.push(track.uuid);
      return {
        ...track,
        start: [track.start[0] + shift[0], track.start[1] + shift[1]] as Point,
        end: [track.end[0] + shift[0], track.end[1] + shift[1]] as Point,
      };
    });
  }
  const next = healTracks({ ...board, tracks, vias });
  return { board: next.board, moved, blocked };
}
