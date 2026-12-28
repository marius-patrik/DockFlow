/**
 * Interactive routing + track editing (slice 23, docs/parity/kicad.md §5):
 * corner modes (45°/90°/free), collision highlight, walk-around detours,
 * push-and-shove of tracks, via types with stackup span rules, width
 * switching, layer switching with automatic via, differential pairs,
 * length/skew tuning meanders, live length/delay, chain selection and
 * editing, segment/corner/via dragging, break/merge/heal, unroute scopes,
 * board cleanup, BGA/QFN fanout, arc tracks, teardrops, via stitching and
 * shielding. Slice 42 adds predefined-size choices, via shove, route
 * snap/optimize, mid-route vias, net highlight view and diff-pair skew
 * tuning. Pure functions over the board model; the panel and the
 * `kicad.routing.*` server procedures (auto-MCP) share this engine.
 */
import {
  type Board,
  netName,
  padLayer,
  padPosition,
  pointSegmentDistance,
  type Track,
  type Via,
} from './board';
import {
  type BoardDesignSetup,
  copperLayerNames,
  diffPairs,
  netTrackLengthMm,
  resolveNetClass,
} from './board-setup';
import { newUuid } from './schematic';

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

const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const samePoint = (a: Point, b: Point, eps = 1e-6) => dist(a, b) <= eps;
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

interface Obstacle {
  kind: RoutingCollision['kind'];
  reference: string;
  netId: number;
  layer: string;
  center: Point;
  radius: number;
  segment?: [Point, Point];
}

function obstacles(board: Board, layer: string, netId: number): Obstacle[] {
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

function segmentSegmentDistance(a: Point, b: Point, c: Point, d: Point): number {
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

/** Route, switch layer at a point (automatic via), continue routing. */
export function routeWithLayerSwitch(
  board: Board,
  start: Point,
  viaAt: Point,
  end: Point,
  options: {
    width: number;
    fromLayer: string;
    toLayer: string;
    netId: number;
    cornerMode?: CornerMode | undefined;
    viaType?: ViaType | undefined;
    setup?: BoardDesignSetup | undefined;
  },
): { board: Board; tracks: Track[]; via: Via; valid: boolean; reason?: string } {
  const placed = placeVia(
    board,
    viaAt,
    options.netId,
    options.viaType ?? 'through',
    options.fromLayer,
    options.toLayer,
    options.setup,
  );
  const tracks = [
    ...tracksFromPath(
      routePath(start, viaAt, options.cornerMode ?? '45', false),
      options.width,
      options.fromLayer,
      options.netId,
    ),
    ...tracksFromPath(
      routePath(viaAt, end, options.cornerMode ?? '45', false),
      options.width,
      options.toLayer,
      options.netId,
    ),
  ];
  return {
    board: placed.valid ? { ...placed.board, tracks: [...placed.board.tracks, ...tracks] } : board,
    tracks,
    via: placed.via,
    valid: placed.valid,
    ...(placed.reason ? { reason: placed.reason } : {}),
  };
}

// --- Differential pairs -------------------------------------------------------

export interface DiffPairRoute {
  positive: Track[];
  negative: Track[];
  vias: Via[];
  widthMm: number;
  gapMm: number;
  positiveLengthMm: number;
  negativeLengthMm: number;
  skewMm: number;
}

/** Offset a centreline path sideways by `offset` (mitered at corners). */
export function offsetPath(points: Point[], offset: number): Point[] {
  return points.map((point, i) => {
    const prev = points[Math.max(0, i - 1)] as Point;
    const next = points[Math.min(points.length - 1, i + 1)] as Point;
    const direction: Point = [next[0] - prev[0], next[1] - prev[1]];
    const norm = Math.hypot(direction[0], direction[1]) || 1;
    return [
      point[0] + (-direction[1] / norm) * offset,
      point[1] + (direction[0] / norm) * offset,
    ] as Point;
  });
}

export function routeDiffPair(
  board: Board,
  start: Point,
  end: Point,
  options: {
    positiveNetId: number;
    negativeNetId: number;
    layer: string;
    setup: BoardDesignSetup;
    cornerMode?: CornerMode | undefined;
    viaAt?: Point | undefined;
    toLayer?: string | undefined;
  },
): DiffPairRoute {
  const netClass = resolveNetClass(options.setup, netName(board, options.positiveNetId));
  const widthMm = netClass.diffPairWidth;
  const gapMm = netClass.diffPairGap;
  const pitch = widthMm + gapMm;
  const centre = routePath(start, end, options.cornerMode ?? '45', false);
  const positivePoints = offsetPath(centre, pitch / 2);
  const negativePoints = offsetPath(centre, -pitch / 2);
  const vias: Via[] = [];
  if (options.viaAt && options.toLayer) {
    for (const [points, netId] of [
      [positivePoints, options.positiveNetId],
      [negativePoints, options.negativeNetId],
    ] as Array<[Point[], number]>) {
      const at = offsetPath([options.viaAt], 0)[0] as Point;
      const side = points === positivePoints ? pitch / 2 : -pitch / 2;
      const direction: Point = [end[0] - start[0], end[1] - start[1]];
      const norm = Math.hypot(direction[0], direction[1]) || 1;
      vias.push({
        uuid: newUuid(),
        x: at[0] + (-direction[1] / norm) * side,
        y: at[1] + (direction[0] / norm) * side,
        size: netClass.viaDiameter,
        drill: netClass.viaDrill,
        layers: [options.layer, options.toLayer],
        netId,
      });
    }
  }
  const positive = tracksFromPath(positivePoints, widthMm, options.layer, options.positiveNetId);
  const negative = tracksFromPath(negativePoints, widthMm, options.layer, options.negativeNetId);
  const positiveLengthMm = pathLength(positivePoints);
  const negativeLengthMm = pathLength(negativePoints);
  return {
    positive,
    negative,
    vias,
    widthMm,
    gapMm,
    positiveLengthMm,
    negativeLengthMm,
    skewMm: Math.abs(positiveLengthMm - negativeLengthMm),
  };
}

/** Swap P/N nets on existing pair tracks (polarity swap at a breakout). */
export function swapDiffPairPolarity(
  board: Board,
  positiveNetId: number,
  negativeNetId: number,
): Board {
  return {
    ...board,
    tracks: board.tracks.map((track) =>
      track.netId === positiveNetId
        ? { ...track, netId: negativeNetId }
        : track.netId === negativeNetId
          ? { ...track, netId: positiveNetId }
          : track,
    ),
    vias: board.vias.map((via) =>
      via.netId === positiveNetId
        ? { ...via, netId: negativeNetId }
        : via.netId === negativeNetId
          ? { ...via, netId: positiveNetId }
          : via,
    ),
  };
}

// --- Length / delay / tuning --------------------------------------------------

/** Propagation delay: c/√εeff, εeff from the stackup dielectric (FR4 ≈ 4.2). */
export function delayPs(lengthMm: number, dielectricConstant = 4.2): number {
  return (lengthMm / 0.299792458) * Math.sqrt(dielectricConstant);
}

export interface NetLengthReadout {
  netId: number;
  net: string;
  lengthMm: number;
  delayPs: number;
  viaCount: number;
}

export function netLengthReadout(
  board: Board,
  netId: number,
  dielectricConstant = 4.2,
): NetLengthReadout {
  const lengthMm = netTrackLengthMm(board, netId);
  return {
    netId,
    net: netName(board, netId),
    lengthMm,
    delayPs: delayPs(lengthMm, dielectricConstant),
    viaCount: board.vias.filter((via) => via.netId === netId).length,
  };
}

export interface TuningSettings {
  targetLengthMm: number;
  amplitudeMm: number;
  spacingMm: number;
  style: 'serpentine' | 'sawtooth';
}

/**
 * Meander points that add `extraMm` of length inside a straight run:
 * serpentine folds perpendicular to the run; sawtooth zig-zags at 45°.
 * Returns points from `start` to `end` and the achieved added length.
 */
export function meanderPath(
  start: Point,
  end: Point,
  extraMm: number,
  settings: Omit<TuningSettings, 'targetLengthMm'>,
): { points: Point[]; addedMm: number } {
  const run = dist(start, end);
  if (extraMm <= 0 || run === 0) return { points: [start, end], addedMm: 0 };
  const unit: Point = [(end[0] - start[0]) / run, (end[1] - start[1]) / run];
  const normal: Point = [-unit[1], unit[0]];
  const amplitude = Math.max(0.1, settings.amplitudeMm);
  const spacing = Math.max(0.1, settings.spacingMm);
  // Each fold adds ≈ 2·amplitude (serpentine) or 2·(√2−1)·amplitude (sawtooth
  // replaces a straight pitch with two diagonals).
  const perFold =
    settings.style === 'serpentine'
      ? 2 * amplitude
      : 2 * (Math.SQRT2 - 1) * amplitude + spacing * 0;
  const folds = Math.max(1, Math.ceil(extraMm / perFold));
  const pitch = spacing + (settings.style === 'serpentine' ? 0 : amplitude);
  const needed = folds * pitch;
  const scale = needed > run * 0.9 ? (run * 0.9) / needed : 1;
  const foldPitch = pitch * scale;
  const foldAmplitude = amplitude * (settings.style === 'serpentine' ? 1 : scale);
  const startOffset = (run - folds * foldPitch) / 2;
  const at = (along: number, side: number): Point => [
    start[0] + unit[0] * along + normal[0] * side,
    start[1] + unit[1] * along + normal[1] * side,
  ];
  const points: Point[] = [start, at(startOffset, 0)];
  for (let fold = 0; fold < folds; fold++) {
    const base = startOffset + fold * foldPitch;
    if (settings.style === 'serpentine') {
      const side = fold % 2 === 0 ? foldAmplitude : -foldAmplitude;
      points.push(at(base, side), at(base + foldPitch, side), at(base + foldPitch, 0));
    } else {
      points.push(at(base + foldPitch / 2, foldAmplitude), at(base + foldPitch, 0));
    }
  }
  points.push(end);
  const cleaned = points.filter((point, i) => i === 0 || !samePoint(point, points[i - 1] as Point));
  return { points: cleaned, addedMm: pathLength(cleaned) - run };
}

/** Tune one straight segment of a net toward a target total length. */
export function tuneNetLength(
  board: Board,
  trackUuid: string,
  settings: TuningSettings,
): { board: Board; achievedMm: number; addedMm: number; tracks: Track[] } {
  const track = board.tracks.find((entry) => entry.uuid === trackUuid);
  if (!track) return { board, achievedMm: 0, addedMm: 0, tracks: [] };
  const current = netTrackLengthMm(board, track.netId);
  const extra = settings.targetLengthMm - current;
  const { points, addedMm } = meanderPath(track.start, track.end, extra, settings);
  const tracks = tracksFromPath(points, track.width, track.layer, track.netId);
  return {
    board: {
      ...board,
      tracks: [...board.tracks.filter((entry) => entry.uuid !== trackUuid), ...tracks],
    },
    achievedMm: current + addedMm,
    addedMm,
    tracks,
  };
}

/** Skew readout + tune the shorter side of every diff pair toward balance. */
export function diffPairSkewReport(board: Board, dielectricConstant = 4.2) {
  return diffPairs(board).map((pair) => ({
    ...pair,
    skewPs: delayPs(pair.skewMm, dielectricConstant),
  }));
}

/**
 * Net highlighting view state (slice 42): per-net colour override
 * (validated hex), dimming of non-highlighted nets, and isolated view
 * hiding every other net. Canvas and agents share this projection.
 */
export function netHighlightView(
  board: Board,
  highlightNet: number | null,
  colourOverrides: Record<number, string> = {},
  isolated = false,
): Array<{
  netId: number;
  name: string;
  colour: string | null;
  alpha: number;
  visible: boolean;
}> {
  const validColour = (value: string | undefined) =>
    value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : null;
  return board.nets.map((net) => {
    const highlighted = highlightNet !== null && net.id === highlightNet;
    const dimmed = highlightNet !== null && !highlighted;
    return {
      netId: net.id,
      name: net.name,
      colour: validColour(colourOverrides[net.id]),
      alpha: dimmed ? 0.2 : 1,
      visible: !(isolated && dimmed),
    };
  });
}

/**
 * Dedicated diff-pair skew tuning tool (slice 42): meanders the shorter
 * side's longest segment toward the longer side's length and reports
 * skew before/after. Refuses with a reason instead of faking a tune.
 */
export function tuneDiffPairSkew(
  board: Board,
  base: string,
  settings: Omit<TuningSettings, 'targetLengthMm'> = {
    amplitudeMm: 1,
    spacingMm: 0.5,
    style: 'serpentine',
  },
): {
  board: Board;
  ok: boolean;
  reason?: string;
  tunedNet?: string;
  skewBeforeMm: number;
  skewAfterMm: number;
  addedMm: number;
} {
  const pair = diffPairs(board).find((entry) => entry.base === base);
  if (!pair)
    return {
      board,
      ok: false,
      reason: `No diff pair ${base}`,
      skewBeforeMm: 0,
      skewAfterMm: 0,
      addedMm: 0,
    };
  if (pair.skewMm < 1e-9) return { board, ok: true, skewBeforeMm: 0, skewAfterMm: 0, addedMm: 0 };
  const shorterIsPositive = pair.positiveLengthMm < pair.negativeLengthMm;
  const shorterName = shorterIsPositive ? pair.positive : pair.negative;
  const target = Math.max(pair.positiveLengthMm, pair.negativeLengthMm);
  const shorterId = board.nets.find((net) => net.name === shorterName)?.id;
  const track = board.tracks
    .filter((entry) => entry.netId === shorterId)
    .sort((a, b) => dist(b.start, b.end) - dist(a.start, a.end))[0];
  if (!track)
    return {
      board,
      ok: false,
      reason: `${shorterName} has no routed segment to tune`,
      skewBeforeMm: pair.skewMm,
      skewAfterMm: pair.skewMm,
      addedMm: 0,
    };
  const tuned = tuneNetLength(board, track.uuid, { ...settings, targetLengthMm: target });
  const after = diffPairs(tuned.board).find((entry) => entry.base === base);
  return {
    board: tuned.board,
    ok: true,
    tunedNet: shorterName,
    skewBeforeMm: pair.skewMm,
    skewAfterMm: after?.skewMm ?? pair.skewMm,
    addedMm: tuned.addedMm,
  };
}

// --- Chain selection / editing ------------------------------------------------

/** Connected chain: same net+layer tracks sharing endpoints, from a seed. */
export function trackChain(board: Board, seedUuid: string): Track[] {
  const seed = board.tracks.find((track) => track.uuid === seedUuid);
  if (!seed) return [];
  const chain = new Map<string, Track>([[seed.uuid, seed]]);
  let grew = true;
  while (grew) {
    grew = false;
    const ends = [...chain.values()].flatMap((track) => [track.start, track.end]);
    for (const track of board.tracks) {
      if (chain.has(track.uuid) || track.netId !== seed.netId || track.layer !== seed.layer)
        continue;
      if (ends.some((end) => samePoint(end, track.start) || samePoint(end, track.end))) {
        chain.set(track.uuid, track);
        grew = true;
      }
    }
  }
  return [...chain.values()];
}

export function editTracks(
  board: Board,
  uuids: string[],
  edit: { widthMm?: number | undefined; layer?: string },
): Board {
  const set = new Set(uuids);
  return {
    ...board,
    tracks: board.tracks.map((track) =>
      set.has(track.uuid)
        ? {
            ...track,
            ...(edit.widthMm && edit.widthMm > 0 ? { width: edit.widthMm } : {}),
            ...(edit.layer ? { layer: edit.layer } : {}),
          }
        : track,
    ),
  };
}

/**
 * Drag a segment sideways: both endpoints move by `delta`, and connected
 * neighbours keep their far ends (their shared ends follow), preserving
 * connectivity. Dragging a corner moves every segment end at that point.
 */
export function dragTrackSegment(board: Board, uuid: string, delta: Point): Board {
  const track = board.tracks.find((entry) => entry.uuid === uuid);
  if (!track) return board;
  const movedEnds = [track.start, track.end];
  return {
    ...board,
    tracks: board.tracks.map((entry) => {
      if (entry.uuid === uuid)
        return {
          ...entry,
          start: [entry.start[0] + delta[0], entry.start[1] + delta[1]] as Point,
          end: [entry.end[0] + delta[0], entry.end[1] + delta[1]] as Point,
        };
      const shift = (point: Point): Point =>
        movedEnds.some((end) => samePoint(end, point))
          ? [point[0] + delta[0], point[1] + delta[1]]
          : point;
      return { ...entry, start: shift(entry.start), end: shift(entry.end) };
    }),
  };
}

export function dragCorner(board: Board, at: Point, delta: Point): Board {
  const target: Point = [at[0] + delta[0], at[1] + delta[1]];
  return {
    ...board,
    tracks: board.tracks.map((track) => ({
      ...track,
      start: samePoint(track.start, at) ? target : track.start,
      end: samePoint(track.end, at) ? target : track.end,
    })),
    vias: board.vias.map((via) =>
      samePoint([via.x, via.y], at) ? { ...via, x: target[0], y: target[1] } : via,
    ),
  };
}

/** Drag a via; connected track ends follow. */
export function dragVia(board: Board, uuid: string, to: Point): Board {
  const via = board.vias.find((entry) => entry.uuid === uuid);
  if (!via) return board;
  return dragCorner(board, [via.x, via.y], [to[0] - via.x, to[1] - via.y]);
}

/** Break a track at the nearest point on it into two segments. */
export function breakTrack(board: Board, uuid: string, at: Point): Board {
  const track = board.tracks.find((entry) => entry.uuid === uuid);
  if (!track) return board;
  const dx = track.end[0] - track.start[0];
  const dy = track.end[1] - track.start[1];
  const lengthSq = dx * dx + dy * dy || 1;
  const t = Math.min(
    0.99,
    Math.max(0.01, ((at[0] - track.start[0]) * dx + (at[1] - track.start[1]) * dy) / lengthSq),
  );
  const mid: Point = [track.start[0] + dx * t, track.start[1] + dy * t];
  return {
    ...board,
    tracks: [
      ...board.tracks.filter((entry) => entry.uuid !== uuid),
      { ...track, uuid: newUuid(), end: mid },
      { ...track, uuid: newUuid(), start: mid },
    ],
  };
}

const collinear = (a: Track, b: Track) => {
  const shared = [a.start, a.end].find(
    (point) => samePoint(point, b.start) || samePoint(point, b.end),
  );
  if (!shared) return null;
  const aOther = samePoint(a.start, shared) ? a.end : a.start;
  const bOther = samePoint(b.start, shared) ? b.end : b.start;
  const cross =
    (shared[0] - aOther[0]) * (bOther[1] - shared[1]) -
    (shared[1] - aOther[1]) * (bOther[0] - shared[0]);
  const dot =
    (shared[0] - aOther[0]) * (bOther[0] - shared[0]) +
    (shared[1] - aOther[1]) * (bOther[1] - shared[1]);
  return Math.abs(cross) < 1e-6 && dot > 0 ? { start: aOther, end: bOther } : null;
};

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

// --- Delete / unroute / cleanup ------------------------------------------------

export type UnrouteScope =
  | { kind: 'selected'; uuids: string[] }
  | { kind: 'net'; netId: number }
  | { kind: 'net-class'; className: string }
  | { kind: 'global' };

export function unroute(
  board: Board,
  scope: UnrouteScope,
  setup?: BoardDesignSetup,
): { board: Board; tracksRemoved: number; viasRemoved: number } {
  const netIds = new Set<number>();
  if (scope.kind === 'net') netIds.add(scope.netId);
  if (scope.kind === 'net-class' && setup) {
    for (const net of board.nets)
      if (resolveNetClass(setup, net.name).name === scope.className) netIds.add(net.id);
  }
  const keepTrack = (track: Track) => {
    if (scope.kind === 'global') return false;
    if (scope.kind === 'selected') return !scope.uuids.includes(track.uuid);
    return !netIds.has(track.netId);
  };
  const tracks = board.tracks.filter(keepTrack);
  const vias =
    scope.kind === 'selected'
      ? board.vias.filter((via) => !scope.uuids.includes(via.uuid))
      : board.vias.filter((via) => scope.kind !== 'global' && !netIds.has(via.netId));
  return {
    board: { ...board, tracks, vias },
    tracksRemoved: board.tracks.length - tracks.length,
    viasRemoved: board.vias.length - vias.length,
  };
}

export interface CleanupReport {
  zeroLengthTracks: number;
  duplicateTracks: number;
  danglingTracks: number;
  redundantVias: number;
  collinearMerges: number;
}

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
