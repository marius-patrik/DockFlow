/** Part 2 of 3 — split from ../routing.ts; entry re-exports all parts. */
import { type Board, netName, type Track, type Via } from '../board';
import {
  type BoardDesignSetup,
  diffPairs,
  netTrackLengthMm,
  resolveNetClass,
} from '../board-setup';
import { newUuid } from '../schematic';
import type { CornerMode, Point, ViaType } from './part-01';
import { dist, pathLength, placeVia, routePath, samePoint, tracksFromPath } from './part-01';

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

export interface TrackHit {
  track: Track;
  /** Perpendicular distance from the point to the segment centreline, mm. */
  distanceMm: number;
  /** True when the point lies on the copper itself (within half width). */
  onCopper: boolean;
  /** Nearest point on the segment. */
  at: Point;
}

const pointSegment = (point: Point, a: Point, b: Point): { distance: number; at: Point } => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0
      ? 0
      : Math.min(1, Math.max(0, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq));
  const at: Point = [a[0] + t * dx, a[1] + t * dy];
  return { distance: dist(point, at), at };
};

/**
 * Canvas hit test for track selection: nearest segment whose copper (or the
 * caller's pick tolerance, whichever reaches further) covers the point.
 * Tracks on `preferredLayer` (the active layer) win over other layers, as
 * in KiCad; hidden layers are excluded via `visibleLayers`. Later-drawn
 * tracks win exact ties.
 */
export function trackAtPoint(
  board: Board,
  point: Point,
  options: {
    toleranceMm?: number | undefined;
    preferredLayer?: string | undefined;
    visibleLayers?: ReadonlySet<string> | undefined;
  } = {},
): TrackHit | null {
  const tolerance = Math.max(0, options.toleranceMm ?? 0);
  const hits: TrackHit[] = [];
  for (const track of board.tracks) {
    if (options.visibleLayers && !options.visibleLayers.has(track.layer)) continue;
    const { distance, at } = pointSegment(point, track.start, track.end);
    if (distance <= Math.max(tolerance, track.width / 2))
      hits.push({ track, distanceMm: distance, onCopper: distance <= track.width / 2, at });
  }
  if (hits.length === 0) return null;
  const preferred = options.preferredLayer
    ? hits.filter((hit) => hit.track.layer === options.preferredLayer)
    : [];
  const pool = preferred.length > 0 ? preferred : hits;
  return pool.reduce((best, hit) => (hit.distanceMm <= best.distanceMm ? hit : best));
}

export interface ViaHit {
  via: Via;
  distanceMm: number;
  onCopper: boolean;
}

/** Canvas hit test for via selection: nearest via covering the point. */
export function viaAtPoint(
  board: Board,
  point: Point,
  options: {
    toleranceMm?: number | undefined;
    visibleLayers?: ReadonlySet<string> | undefined;
  } = {},
): ViaHit | null {
  const tolerance = Math.max(0, options.toleranceMm ?? 0);
  let best: ViaHit | null = null;
  for (const via of board.vias) {
    if (options.visibleLayers && !via.layers.some((layer) => options.visibleLayers?.has(layer)))
      continue;
    const distanceMm = dist(point, [via.x, via.y]);
    if (distanceMm > Math.max(tolerance, via.size / 2)) continue;
    if (!best || distanceMm <= best.distanceMm)
      best = { via, distanceMm, onCopper: distanceMm <= via.size / 2 };
  }
  return best;
}

/**
 * Delete track segments (a selection or a whole chain) and/or vias.
 * Locked items are kept and reported, never silently removed.
 */
export function deleteRoutingItems(
  board: Board,
  uuids: string[],
): { board: Board; removedTracks: number; removedVias: number; lockedKept: string[] } {
  const set = new Set(uuids);
  const lockedKept = [
    ...board.tracks.filter((track) => set.has(track.uuid) && track.locked),
    ...board.vias.filter((via) => set.has(via.uuid) && via.locked),
  ].map((item) => item.uuid);
  const tracks = board.tracks.filter((track) => !set.has(track.uuid) || track.locked);
  const vias = board.vias.filter((via) => !set.has(via.uuid) || via.locked);
  return {
    board: { ...board, tracks, vias },
    removedTracks: board.tracks.length - tracks.length,
    removedVias: board.vias.length - vias.length,
    lockedKept,
  };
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
 * Segment / corner / via dragging (row 34). Only electrically connected
 * ends follow: same net, and same layer unless a via at the point joins
 * the layers in its span. Coincident ends of another net or an unjoined
 * layer are untouched. A locked drag target refuses; locked neighbours
 * stay put and are reported (the drag disconnects from them). In `45`
 * (default) and `90` angle modes a neighbour whose shared end moves is
 * re-routed to its far end with a jog, so every leg stays on the angle
 * grid instead of stretching to an arbitrary angle; `free` stretches.
 */
export interface RoutingDragOptions {
  angleMode?: CornerMode | undefined;
}

export interface RoutingDragResult {
  board: Board;
  movedTrackUuids: string[];
  insertedTrackUuids: string[];
  removedTrackUuids: string[];
  movedViaUuids: string[];
  skippedLockedTrackUuids: string[];
  skippedLockedViaUuids: string[];
}

interface MovedEnd {
  track: Track;
  end: 'start' | 'end';
  to: Point;
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const shifted = (point: Point, delta: Point): Point => [
  round6(point[0] + delta[0]),
  round6(point[1] + delta[1]),
];

function assertFiniteDelta(delta: Point): void {
  if (!Number.isFinite(delta[0]) || !Number.isFinite(delta[1]))
    throw new Error('drag delta must be finite');
}

function applyDrag(
  board: Board,
  delta: Point,
  angleMode: CornerMode,
  seedEnds: MovedEnd[],
  seedVias: Via[],
): RoutingDragResult {
  const empty: RoutingDragResult = {
    board,
    movedTrackUuids: [],
    insertedTrackUuids: [],
    removedTrackUuids: [],
    movedViaUuids: [],
    skippedLockedTrackUuids: [],
    skippedLockedViaUuids: [],
  };
  if (delta[0] === 0 && delta[1] === 0) return empty;

  const movedEnds = new Map<string, MovedEnd>();
  const addEnd = (track: Track, end: 'start' | 'end') => {
    const key = `${track.uuid}:${end}`;
    if (!movedEnds.has(key))
      movedEnds.set(key, { track, end, to: shifted(track[end], delta) });
  };
  for (const seed of seedEnds) addEnd(seed.track, seed.end);

  const movedVias: Via[] = [];
  const skippedLockedViaUuids: string[] = [];
  for (const via of seedVias) {
    if (via.locked) {
      if (!skippedLockedViaUuids.includes(via.uuid)) skippedLockedViaUuids.push(via.uuid);
      continue;
    }
    if (movedVias.some((entry) => entry.uuid === via.uuid)) continue;
    movedVias.push(via);
    // A moving via carries same-net ends on every layer in its span.
    for (const track of board.tracks) {
      if (track.netId !== via.netId || !via.layers.includes(track.layer)) continue;
      for (const end of ['start', 'end'] as const)
        if (samePoint(track[end], [via.x, via.y])) addEnd(track, end);
    }
  }

  const movedTrackUuids: string[] = [];
  const insertedTrackUuids: string[] = [];
  const removedTrackUuids: string[] = [];
  const skippedLockedTrackUuids: string[] = [];
  const tracks: Track[] = [];
  for (const track of board.tracks) {
    const startMove = movedEnds.get(`${track.uuid}:start`);
    const endMove = movedEnds.get(`${track.uuid}:end`);
    if (!startMove && !endMove) {
      tracks.push(track);
      continue;
    }
    if (track.locked) {
      skippedLockedTrackUuids.push(track.uuid);
      tracks.push(track);
      continue;
    }
    movedTrackUuids.push(track.uuid);
    if (startMove && endMove) {
      tracks.push({ ...track, start: startMove.to, end: endMove.to });
      continue;
    }
    const move = (startMove ?? endMove) as MovedEnd;
    const far = move.end === 'start' ? track.end : track.start;
    const path = routePath(move.to, far, angleMode, false).filter(
      (point, i, all) => i === 0 || !samePoint(point, all[i - 1] as Point),
    );
    if (path.length < 2) {
      removedTrackUuids.push(track.uuid);
      continue;
    }
    // The original track keeps the leg touching the dragged point, so its
    // identity (and the dragged end) survives; jog legs are new segments.
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i] as Point;
      const b = path[i + 1] as Point;
      if (i === 0) {
        tracks.push(
          move.end === 'start'
            ? { ...track, start: a, end: b }
            : { ...track, start: b, end: a },
        );
      } else {
        const leg: Track = { ...track, uuid: newUuid(), start: a, end: b };
        insertedTrackUuids.push(leg.uuid);
        tracks.push(leg);
      }
    }
  }

  const movedViaUuids = movedVias.map((via) => via.uuid);
  return {
    board: {
      ...board,
      tracks,
      vias: board.vias.map((via) =>
        movedViaUuids.includes(via.uuid)
          ? { ...via, x: round6(via.x + delta[0]), y: round6(via.y + delta[1]) }
          : via,
      ),
    },
    movedTrackUuids,
    insertedTrackUuids,
    removedTrackUuids,
    movedViaUuids,
    skippedLockedTrackUuids,
    skippedLockedViaUuids,
  };
}

/** Same-net vias sitting on any of `points`. */
const viasAt = (board: Board, points: Point[], netId: number, layer: string): Via[] =>
  board.vias.filter(
    (via) =>
      via.netId === netId &&
      via.layers.includes(layer) &&
      points.some((point) => samePoint([via.x, via.y], point)),
  );

export function dragTrackSegmentDetailed(
  board: Board,
  uuid: string,
  delta: Point,
  options: RoutingDragOptions = {},
): RoutingDragResult {
  assertFiniteDelta(delta);
  const track = board.tracks.find((entry) => entry.uuid === uuid);
  if (!track) throw new Error(`track ${uuid} not found`);
  if (track.locked) throw new Error(`track ${uuid} is locked`);
  const seedEnds: MovedEnd[] = [
    { track, end: 'start', to: shifted(track.start, delta) },
    { track, end: 'end', to: shifted(track.end, delta) },
  ];
  for (const entry of board.tracks) {
    if (entry.uuid === uuid || entry.netId !== track.netId || entry.layer !== track.layer)
      continue;
    for (const end of ['start', 'end'] as const)
      if (samePoint(entry[end], track.start) || samePoint(entry[end], track.end))
        seedEnds.push({ track: entry, end, to: shifted(entry[end], delta) });
  }
  return applyDrag(
    board,
    delta,
    options.angleMode ?? '45',
    seedEnds,
    viasAt(board, [track.start, track.end], track.netId, track.layer),
  );
}

export function dragTrackSegment(
  board: Board,
  uuid: string,
  delta: Point,
  options: RoutingDragOptions = {},
): Board {
  return dragTrackSegmentDetailed(board, uuid, delta, options).board;
}

export function dragCornerDetailed(
  board: Board,
  at: Point,
  delta: Point,
  options: RoutingDragOptions & { netId?: number | undefined; layer?: string | undefined } = {},
): RoutingDragResult {
  assertFiniteDelta(delta);
  const incident = board.tracks.filter(
    (track) => samePoint(track.start, at) || samePoint(track.end, at),
  );
  const viasHere = board.vias.filter((via) => samePoint([via.x, via.y], at));
  const netIds = [...new Set([...incident.map((t) => t.netId), ...viasHere.map((v) => v.netId)])];
  const netId = options.netId ?? (netIds.length === 1 ? netIds[0] : undefined);
  if (netId === undefined)
    throw new Error(
      netIds.length === 0
        ? 'no track or via at the drag corner'
        : `drag corner is ambiguous across nets ${netIds.join(', ')}; pass netId`,
    );
  const scopedVias = viasHere.filter((via) => via.netId === netId);
  const scoped = incident.filter((track) => track.netId === netId);
  const layers = [...new Set(scoped.map((track) => track.layer))];
  // Without a via joining them, same-net ends on different layers at one
  // point are not connected; refuse to guess which layer's corner it is.
  if (!options.layer && scopedVias.length === 0 && layers.length > 1)
    throw new Error(
      `drag corner is ambiguous across layers ${layers.join(', ')} with no via; pass layer`,
    );
  const seedEnds: MovedEnd[] = [];
  const joinedLayers = scopedVias.flatMap((via) => via.layers);
  for (const track of scoped) {
    if (joinedLayers.length > 0 && !joinedLayers.includes(track.layer)) continue;
    if (options.layer && track.layer !== options.layer && joinedLayers.length === 0) continue;
    for (const end of ['start', 'end'] as const)
      if (samePoint(track[end], at))
        seedEnds.push({ track, end, to: shifted(track[end], delta) });
  }
  if (seedEnds.length === 0 && scopedVias.length === 0)
    throw new Error('no track or via at the drag corner for that net/layer');
  return applyDrag(board, delta, options.angleMode ?? '45', seedEnds, scopedVias);
}

export function dragCorner(
  board: Board,
  at: Point,
  delta: Point,
  options: RoutingDragOptions & { netId?: number | undefined; layer?: string | undefined } = {},
): Board {
  return dragCornerDetailed(board, at, delta, options).board;
}

/** Drag a via; same-net track ends on its span layers follow. */
export function dragViaDetailed(
  board: Board,
  uuid: string,
  to: Point,
  options: RoutingDragOptions = {},
): RoutingDragResult {
  if (!Number.isFinite(to[0]) || !Number.isFinite(to[1]))
    throw new Error('drag target must be finite');
  const via = board.vias.find((entry) => entry.uuid === uuid);
  if (!via) throw new Error(`via ${uuid} not found`);
  if (via.locked) throw new Error(`via ${uuid} is locked`);
  return applyDrag(board, [to[0] - via.x, to[1] - via.y], options.angleMode ?? '45', [], [via]);
}

export function dragVia(
  board: Board,
  uuid: string,
  to: Point,
  options: RoutingDragOptions = {},
): Board {
  return dragViaDetailed(board, uuid, to, options).board;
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

export const collinear = (a: Track, b: Track) => {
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
