/** Part 1 of 3 — split from ../routing.ts; entry re-exports all parts. */
import {
  type Board,
  netName,
  padLayer,
  padPosition,
  pointSegmentDistance,
  type Track,
  type Via,
} from '../board';
import { type BoardDesignSetup, copperLayerNames, resolveNetClass } from '../board-setup';
import { newUuid } from '../schematic';
import { healTracks } from './part-02';

export type Point = [number, number];
export type CornerMode = '45' | '90' | 'free';
export type RouterMode = 'highlight' | 'shove' | 'walk-around';
export type ViaType = 'through' | 'blind' | 'buried' | 'microvia';

export interface RoutingOptions {
  cornerMode: CornerMode;
  routerMode: RouterMode;
  snapToPads: boolean;
  optimize: boolean;
  removeRedundant: boolean;
  viaType: ViaType;
}

export function normalizeRoutingOptions(input: unknown): RoutingOptions {
  const raw = (input ?? {}) as Partial<RoutingOptions>;
  return {
    cornerMode: raw.cornerMode === '90' || raw.cornerMode === 'free' ? raw.cornerMode : '45',
    routerMode:
      raw.routerMode === 'shove' || raw.routerMode === 'walk-around' ? raw.routerMode : 'highlight',
    snapToPads: raw.snapToPads !== false,
    optimize: raw.optimize !== false,
    removeRedundant: raw.removeRedundant !== false,
    viaType:
      raw.viaType === 'blind' || raw.viaType === 'buried' || raw.viaType === 'microvia'
        ? raw.viaType
        : 'through',
  };
}

export const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const samePoint = (a: Point, b: Point, eps = 1e-6) => dist(a, b) <= eps;
export const pathLength = (points: Point[]) =>
  points.slice(1).reduce((sum, point, i) => sum + dist(points[i] as Point, point), 0);

/** Route points for a corner mode. `horizontalFirst` picks the 90° elbow. */
export function routePath(
  start: Point,
  end: Point,
  mode: CornerMode = '45',
  horizontalFirst = true,
): Point[] {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  if (dx === 0 || dy === 0 || mode === 'free') return [start, end];
  if (mode === '90') {
    return horizontalFirst
      ? [start, [end[0], start[1]] as Point, end]
      : [start, [start[0], end[1]] as Point, end];
  }
  if (Math.abs(dx) === Math.abs(dy)) return [start, end];
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  const corner: Point = horizontalFirst
    ? [end[0] - Math.sign(dx) * diagonal, start[1] + Math.sign(dy) * diagonal]
    : [start[0] + Math.sign(dx) * diagonal, start[1] + Math.sign(dy) * diagonal];
  // horizontalFirst=false is the classic diagonal-first KiCad corner.
  return horizontalFirst
    ? [start, [corner[0], start[1]] as Point, corner, end].filter(
        (point, i, all) => i === 0 || !samePoint(point, all[i - 1] as Point),
      )
    : [start, corner, end];
}

export function tracksFromPath(
  points: Point[],
  width: number,
  layer: string,
  netId: number,
): Track[] {
  return points
    .slice(1)
    .map((end, i) => ({
      uuid: newUuid(),
      start: points[i] as Point,
      end,
      width,
      layer,
      netId,
    }))
    .filter((track) => dist(track.start, track.end) > 1e-9);
}

// --- Collision highlight / walk-around / shove -------------------------------

export interface RoutingCollision {
  kind: 'pad' | 'track' | 'via';
  reference: string;
  netId: number;
  clearanceMm: number;
  requiredMm: number;
}

export interface Obstacle {
  kind: RoutingCollision['kind'];
  reference: string;
  netId: number;
  layer: string;
  center: Point;
  radius: number;
  segment?: [Point, Point];
}

export function obstacles(board: Board, layer: string, netId: number): Obstacle[] {
  const list: Obstacle[] = [];
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      if (pad.netId === netId) continue;
      if (pad.type !== 'thru_hole' && padLayer(fp, pad) !== layer) continue;
      list.push({
        kind: 'pad',
        reference: `${fp.reference}.${pad.number}`,
        netId: pad.netId,
        layer,
        center: padPosition(fp, pad),
        radius: Math.max(pad.width, pad.height) / 2,
      });
    }
  }
  for (const track of board.tracks) {
    if (track.netId === netId || track.layer !== layer) continue;
    list.push({
      kind: 'track',
      reference: track.uuid,
      netId: track.netId,
      layer,
      center: [(track.start[0] + track.end[0]) / 2, (track.start[1] + track.end[1]) / 2],
      radius: track.width / 2,
      segment: [track.start, track.end],
    });
  }
  for (const via of board.vias) {
    if (via.netId === netId) continue;
    list.push({
      kind: 'via',
      reference: via.uuid,
      netId: via.netId,
      layer,
      center: [via.x, via.y],
      radius: via.size / 2,
    });
  }
  return list;
}

export function segmentSegmentDistance(a: Point, b: Point, c: Point, d: Point): number {
  const orient = (p: Point, q: Point, r: Point) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 * o2 < 0 && o3 * o4 < 0) return 0;
  return Math.min(
    pointSegmentDistance(c[0], c[1], a, b),
    pointSegmentDistance(d[0], d[1], a, b),
    pointSegmentDistance(a[0], a[1], c, d),
    pointSegmentDistance(b[0], b[1], c, d),
  );
}

/** Clearance violations a candidate path would create (highlight mode). */
export function routingCollisions(
  board: Board,
  points: Point[],
  width: number,
  layer: string,
  netId: number,
  clearanceMm: number,
): RoutingCollision[] {
  const collisions: RoutingCollision[] = [];
  for (const obstacle of obstacles(board, layer, netId)) {
    let nearest = Number.POSITIVE_INFINITY;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1] as Point;
      const b = points[i] as Point;
      nearest = Math.min(
        nearest,
        obstacle.segment
          ? segmentSegmentDistance(a, b, obstacle.segment[0], obstacle.segment[1])
          : pointSegmentDistance(obstacle.center[0], obstacle.center[1], a, b),
      );
    }
    const clearance = nearest - width / 2 - obstacle.radius;
    if (clearance < clearanceMm) {
      collisions.push({
        kind: obstacle.kind,
        reference: obstacle.reference,
        netId: obstacle.netId,
        clearanceMm: Math.round(clearance * 1000) / 1000,
        requiredMm: clearanceMm,
      });
    }
  }
  return collisions.sort((a, b) => a.clearanceMm - b.clearanceMm);
}

/**
 * Walk-around: detour the straight start→end path around inflated circular
 * obstacle halos on the side that keeps the path shorter. Obstacles whose
 * halo the direct path already clears are ignored.
 */
export function walkAroundPath(
  board: Board,
  start: Point,
  end: Point,
  width: number,
  layer: string,
  netId: number,
  clearanceMm: number,
): Point[] {
  const blocking = obstacles(board, layer, netId).filter((obstacle) => {
    const halo = obstacle.radius + width / 2 + clearanceMm;
    const nearest = obstacle.segment
      ? segmentSegmentDistance(start, end, obstacle.segment[0], obstacle.segment[1])
      : pointSegmentDistance(obstacle.center[0], obstacle.center[1], start, end);
    return nearest < halo;
  });
  if (blocking.length === 0) return routePath(start, end, '45', false);
  // Detour around the inflated bounding box of everything blocking: the
  // clearance halo made rectangular, entered/exited at its near corners.
  const pad = width / 2 + clearanceMm + 0.05;
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const obstacle of blocking) {
    const points = obstacle.segment ?? [obstacle.center];
    for (const point of points) {
      minX = Math.min(minX, point[0] - obstacle.radius - pad);
      maxX = Math.max(maxX, point[0] + obstacle.radius + pad);
      minY = Math.min(minY, point[1] - obstacle.radius - pad);
      maxY = Math.max(maxY, point[1] + obstacle.radius + pad);
    }
  }
  const forward = end[0] >= start[0];
  const entryX = forward ? minX : maxX;
  const exitX = forward ? maxX : minX;
  const above: Point[] = [start, [entryX, maxY], [exitX, maxY], end];
  const below: Point[] = [start, [entryX, minY], [exitX, minY], end];
  const clear = (points: Point[]) =>
    routingCollisions(board, points, width, layer, netId, clearanceMm).length === 0;
  if (clear(above) && (!clear(below) || pathLength(above) <= pathLength(below))) return above;
  if (clear(below)) return below;
  return pathLength(above) <= pathLength(below) ? above : below;
}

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

// --- Vias --------------------------------------------------------------------

export const VIA_TYPE_CYCLE: ViaType[] = ['through', 'blind', 'buried', 'microvia'];
export const nextViaType = (type: ViaType): ViaType =>
  VIA_TYPE_CYCLE[(VIA_TYPE_CYCLE.indexOf(type) + 1) % VIA_TYPE_CYCLE.length] as ViaType;

/**
 * Layer span for a via type against the copper stack. Through spans the
 * whole stack; blind starts/ends on an outer layer; buried stays inner;
 * microvia joins adjacent layers and needs a laser-drill size.
 */
export function viaSpan(
  type: ViaType,
  fromLayer: string,
  toLayer: string,
  copperLayers: string[],
): { layers: [string, string]; valid: boolean; reason?: string } {
  const from = copperLayers.indexOf(fromLayer);
  const to = copperLayers.indexOf(toLayer);
  if (from < 0 || to < 0 || from === to)
    return { layers: [fromLayer, toLayer], valid: false, reason: 'Via needs two copper layers' };
  const outer = (index: number) => index === 0 || index === copperLayers.length - 1;
  if (type === 'through' && !(outer(from) && outer(to)))
    return { layers: [fromLayer, toLayer], valid: false, reason: 'Through via spans outer layers' };
  if (type === 'blind' && outer(from) === outer(to))
    return {
      layers: [fromLayer, toLayer],
      valid: false,
      reason: 'Blind via joins an outer layer to an inner layer',
    };
  if (type === 'buried' && (outer(from) || outer(to)))
    return {
      layers: [fromLayer, toLayer],
      valid: false,
      reason: 'Buried via joins two inner layers',
    };
  if (type === 'microvia' && Math.abs(from - to) !== 1)
    return {
      layers: [fromLayer, toLayer],
      valid: false,
      reason: 'Microvia joins adjacent layers only',
    };
  return { layers: [fromLayer, toLayer], valid: true };
}

export interface ViaSize {
  diameter: number;
  drill: number;
}

export function placeVia(
  board: Board,
  at: Point,
  netId: number,
  type: ViaType,
  fromLayer: string,
  toLayer: string,
  setup?: BoardDesignSetup,
  sizeOverride?: ViaSize,
): { board: Board; via: Via; valid: boolean; reason?: string } {
  const copper = setup ? copperLayerNames(setup.copperLayers) : ['F.Cu', 'B.Cu'];
  const span = viaSpan(type, fromLayer, toLayer, copper);
  const netClass = setup ? resolveNetClass(setup, netName(board, netId)) : null;
  const via: Via = {
    uuid: newUuid(),
    x: at[0],
    y: at[1],
    size:
      type === 'microvia'
        ? 0.25
        : (sizeOverride?.diameter ?? netClass?.viaDiameter ?? board.setup.viaSize),
    drill:
      type === 'microvia'
        ? 0.1
        : (sizeOverride?.drill ?? netClass?.viaDrill ?? board.setup.viaDrill),
    layers: span.layers,
    netId,
  };
  return {
    board: span.valid ? { ...board, vias: [...board.vias, via] } : board,
    via,
    valid: span.valid,
    ...(span.reason ? { reason: span.reason } : {}),
  };
}

// --- Width switching / layer switching ---------------------------------------

/** Width choices mid-route: net class, predefined sizes, custom value. */
export function widthChoices(
  setup: BoardDesignSetup,
  net: string,
  customMm?: number,
): Array<{ label: string; widthMm: number; source: 'net-class' | 'predefined' | 'custom' }> {
  const netClass = resolveNetClass(setup, net);
  const choices: Array<{
    label: string;
    widthMm: number;
    source: 'net-class' | 'predefined' | 'custom';
  }> = [
    { label: `${netClass.name} class`, widthMm: netClass.trackWidth, source: 'net-class' },
    ...setup.predefinedTrackWidths.map((widthMm) => ({
      label: `${widthMm} mm`,
      widthMm,
      source: 'predefined' as const,
    })),
  ];
  if (customMm && customMm > 0)
    choices.push({ label: `Custom ${customMm} mm`, widthMm: customMm, source: 'custom' });
  return choices;
}

/**
 * Predefined-size choices for the routing pickers (slice 42): track
 * widths, via sizes and diff-pair dimensions, net-class entry first then
 * the setup's predefined lists, each labelled with its source.
 */
export function predefinedSizeChoices(setup: BoardDesignSetup, net: string) {
  const netClass = resolveNetClass(setup, net);
  return {
    trackWidths: widthChoices(setup, net),
    viaSizes: [
      {
        label: `${netClass.name} class`,
        diameter: netClass.viaDiameter,
        drill: netClass.viaDrill,
        source: 'net-class' as const,
      },
      ...setup.predefinedViaSizes.map((size) => ({
        label: `${size.diameter} / ${size.drill} mm`,
        diameter: size.diameter,
        drill: size.drill,
        source: 'predefined' as const,
      })),
    ],
    diffPairs: [
      {
        label: `${netClass.name} class`,
        width: netClass.diffPairWidth,
        gap: netClass.diffPairGap,
        source: 'net-class' as const,
      },
      ...setup.predefinedDiffPairs.map((pair) => ({
        label: `${pair.width} / ${pair.gap} mm`,
        width: pair.width,
        gap: pair.gap,
        source: 'predefined' as const,
      })),
    ],
  };
}

/**
 * Router snap/optimize settings applied to a candidate path (slice 42):
 * removeRedundant drops duplicate and collinear intermediate points;
 * optimize additionally collapses a dogleg whose endpoints are axis- or
 * diagonal-aligned into the direct segment.
 */
export function optimizeRoutePoints(
  points: Point[],
  options: { optimize: boolean; removeRedundant: boolean },
): Point[] {
  if (points.length < 3 || (!options.optimize && !options.removeRedundant)) return points;
  let result = points.filter((point, i) => i === 0 || !samePoint(point, points[i - 1] as Point));
  if (options.removeRedundant) {
    result = result.filter((point, i) => {
      if (i === 0 || i === result.length - 1) return true;
      const prev = result[i - 1] as Point;
      const next = result[i + 1] as Point;
      const cross =
        (point[0] - prev[0]) * (next[1] - prev[1]) - (point[1] - prev[1]) * (next[0] - prev[0]);
      const between =
        (point[0] - prev[0]) * (point[0] - next[0]) <= 0 &&
        (point[1] - prev[1]) * (point[1] - next[1]) <= 0;
      return !(Math.abs(cross) < 1e-9 && between);
    });
  }
  if (options.optimize && result.length > 2) {
    const start = result[0] as Point;
    const end = result[result.length - 1] as Point;
    const dx = Math.abs(end[0] - start[0]);
    const dy = Math.abs(end[1] - start[1]);
    if (dx < 1e-9 || dy < 1e-9 || Math.abs(dx - dy) < 1e-9) result = [start, end];
  }
  return result;
}

/** Snap a route point to the nearest pad centre when snap is on. */
export function snapRoutePoint(
  board: Board,
  point: Point,
  enabled: boolean,
  radiusMm = 1.5,
): { point: Point; snappedTo?: string } {
  if (!enabled) return { point };
  let best: { point: Point; reference: string; distance: number } | null = null;
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      const centre = padPosition(fp, pad);
      const distance = dist(point, centre);
      if (distance <= radiusMm && (!best || distance < best.distance))
        best = { point: centre, reference: `${fp.reference}.${pad.number}`, distance };
    }
  }
  return best ? { point: best.point, snappedTo: best.reference } : { point };
}

/**
 * Via placement while routing (V, slice 42): places the via at the
 * cursor, routing continues on the via's far layer; reports the next
 * type in the cycle for Shift+V. Through vias span the outer layers,
 * other types step to the adjacent copper layer toward the far side.
 */
export function midRouteVia(
  board: Board,
  at: Point,
  netId: number,
  type: ViaType,
  fromLayer: string,
  setup?: BoardDesignSetup,
  sizeOverride?: ViaSize,
): {
  board: Board;
  via: Via;
  valid: boolean;
  reason?: string;
  continueLayer: string;
  nextType: ViaType;
} {
  const copper = setup ? copperLayerNames(setup.copperLayers) : ['F.Cu', 'B.Cu'];
  const from = Math.max(0, copper.indexOf(fromLayer));
  const far =
    type === 'through'
      ? from === 0
        ? (copper[copper.length - 1] as string)
        : (copper[0] as string)
      : (copper[from === copper.length - 1 ? from - 1 : from + 1] as string);
  const placed = placeVia(board, at, netId, type, fromLayer, far, setup, sizeOverride);
  return {
    ...placed,
    continueLayer: placed.valid ? far : fromLayer,
    nextType: nextViaType(type),
  };
}
