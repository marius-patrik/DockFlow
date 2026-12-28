/** Part 3 of 3 — split from ../routing.ts; entry re-exports all parts. */
import { type Board, padLayer, padPosition, type Track, type Via } from '../board';
import { newUuid } from '../schematic';
import type { Point } from './part-01';
import { dist, samePoint, tracksFromPath } from './part-01';
import type { CleanupReport } from './part-02';
import { healTracks } from './part-02';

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

// --- Fanout / arc / teardrop / stitching / shielding ---------------------------

/**
 * BGA/QFN escape fanout: each pad of the footprint gets a stub outward from
 * the package centre (45° dog-bone) ending in a via, ready to route away.
 */
export function fanoutFootprint(
  board: Board,
  footprintUuid: string,
  options: {
    stubMm?: number | undefined;
    toLayer?: string | undefined;
    widthMm?: number | undefined;
  } = {},
): { board: Board; tracks: Track[]; vias: Via[] } {
  const fp = board.footprints.find((entry) => entry.uuid === footprintUuid);
  if (!fp) return { board, tracks: [], vias: [] };
  const stub = options.stubMm ?? 0.8;
  const tracks: Track[] = [];
  const vias: Via[] = [];
  for (const pad of fp.pads) {
    if (pad.netId === 0) continue;
    const at = padPosition(fp, pad);
    const away: Point = [at[0] - fp.x, at[1] - fp.y];
    const norm = Math.hypot(away[0], away[1]);
    const unit: Point = norm < 1e-6 ? [1, 0] : [away[0] / norm, away[1] / norm];
    // Snap escape direction to the nearest 45° for dog-bone geometry.
    const angle = Math.round(Math.atan2(unit[1], unit[0]) / (Math.PI / 4)) * (Math.PI / 4);
    const escapePoint: Point = [at[0] + Math.cos(angle) * stub, at[1] + Math.sin(angle) * stub];
    tracks.push({
      uuid: newUuid(),
      start: at,
      end: escapePoint,
      width: options.widthMm ?? board.setup.trackWidth,
      layer: padLayer(fp, pad),
      netId: pad.netId,
    });
    vias.push({
      uuid: newUuid(),
      x: escapePoint[0],
      y: escapePoint[1],
      size: board.setup.viaSize,
      drill: board.setup.viaDrill,
      layers: [padLayer(fp, pad), options.toLayer ?? (fp.layer === 'B.Cu' ? 'F.Cu' : 'B.Cu')],
      netId: pad.netId,
    });
  }
  return {
    board: { ...board, tracks: [...board.tracks, ...tracks], vias: [...board.vias, ...vias] },
    tracks,
    vias,
  };
}

/** Arc track as polyline segments (RF bend), with true arc length. */
export function arcTrack(
  center: Point,
  radiusMm: number,
  startAngleDeg: number,
  endAngleDeg: number,
  width: number,
  layer: string,
  netId: number,
): { tracks: Track[]; lengthMm: number } {
  const sweep = ((endAngleDeg - startAngleDeg) * Math.PI) / 180;
  const steps = Math.max(4, Math.ceil(Math.abs(sweep) / (Math.PI / 36)));
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = ((startAngleDeg + ((endAngleDeg - startAngleDeg) * i) / steps) * Math.PI) / 180;
    points.push([center[0] + Math.cos(angle) * radiusMm, center[1] + Math.sin(angle) * radiusMm]);
  }
  return {
    tracks: tracksFromPath(points, width, layer, netId),
    lengthMm: Math.abs(sweep) * radiusMm,
  };
}

/** Teardrop polygon where a track meets a pad/via (fillet toward the track). */
export function teardropPolygon(
  center: Point,
  padRadiusMm: number,
  trackDirection: Point,
  lengthMm: number,
): Point[] {
  const norm = Math.hypot(trackDirection[0], trackDirection[1]) || 1;
  const unit: Point = [trackDirection[0] / norm, trackDirection[1] / norm];
  const normal: Point = [-unit[1], unit[0]];
  const tip: Point = [
    center[0] + unit[0] * (padRadiusMm + lengthMm),
    center[1] + unit[1] * (padRadiusMm + lengthMm),
  ];
  const points: Point[] = [tip];
  for (let i = 0; i <= 8; i++) {
    const angle = Math.PI * (0.5 + i / 8); // around the far side of the pad
    const local: Point = [Math.cos(angle), Math.sin(angle)];
    points.push([
      center[0] + (unit[0] * local[0] + normal[0] * local[1]) * padRadiusMm,
      center[1] + (unit[1] * local[0] + normal[1] * local[1]) * padRadiusMm,
    ]);
  }
  return points;
}

/** Via stitching: grid of vias for a net inside a polygon (zone fill). */
export function viaStitching(
  board: Board,
  polygon: Point[],
  netId: number,
  spacingMm: number,
  layers: [string, string] = ['F.Cu', 'B.Cu'],
): { board: Board; vias: Via[] } {
  if (polygon.length < 3 || spacingMm <= 0) return { board, vias: [] };
  const xs = polygon.map((point) => point[0]);
  const ys = polygon.map((point) => point[1]);
  const inside = (point: Point) => {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i] as Point;
      const b = polygon[j] as Point;
      if (
        a[1] > point[1] !== b[1] > point[1] &&
        point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]
      )
        result = !result;
    }
    return result;
  };
  const vias: Via[] = [];
  let row = 0;
  for (let y = Math.min(...ys) + spacingMm / 2; y < Math.max(...ys); y += spacingMm, row++) {
    const offset = row % 2 === 0 ? 0 : spacingMm / 2;
    for (let x = Math.min(...xs) + spacingMm / 2 + offset; x < Math.max(...xs); x += spacingMm) {
      if (!inside([x, y])) continue;
      if (board.vias.some((via) => dist([via.x, via.y], [x, y]) < spacingMm / 2)) continue;
      vias.push({
        uuid: newUuid(),
        x,
        y,
        size: board.setup.viaSize,
        drill: board.setup.viaDrill,
        layers,
        netId,
      });
    }
  }
  return { board: { ...board, vias: [...board.vias, ...vias] }, vias };
}

/** Via shielding: rows of ground vias flanking a track at a clearance. */
export function viaShielding(
  board: Board,
  trackUuid: string,
  shieldNetId: number,
  spacingMm: number,
  offsetMm: number,
): { board: Board; vias: Via[] } {
  const track = board.tracks.find((entry) => entry.uuid === trackUuid);
  if (!track || spacingMm <= 0) return { board, vias: [] };
  const length = dist(track.start, track.end);
  const unit: Point = [
    (track.end[0] - track.start[0]) / (length || 1),
    (track.end[1] - track.start[1]) / (length || 1),
  ];
  const normal: Point = [-unit[1], unit[0]];
  const vias: Via[] = [];
  for (let along = spacingMm / 2; along < length; along += spacingMm) {
    for (const side of [1, -1]) {
      vias.push({
        uuid: newUuid(),
        x: track.start[0] + unit[0] * along + normal[0] * side * offsetMm,
        y: track.start[1] + unit[1] * along + normal[1] * side * offsetMm,
        size: board.setup.viaSize,
        drill: board.setup.viaDrill,
        layers: ['F.Cu', 'B.Cu'],
        netId: shieldNetId,
      });
    }
  }
  return { board: { ...board, vias: [...board.vias, ...vias] }, vias };
}
