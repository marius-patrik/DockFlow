import type {
  BlenderMaskLayer,
  BlenderMotionModel,
  BlenderSceneDocument,
  BlenderTrack,
  BlenderTracking,
} from './scene-types';

/** Motion Tracking & Masking engine (slice 35, §17): pure, shared.
 * Pattern matching, motion-model fits, Brown distortion, camera-solve
 * readout, stabilization, mask rasterisation, export/import. */

export const TRACKING_CATALOGUE = {
  motionModels: [
    'translation',
    'translationRotation',
    'translationScale',
    'affine',
    'perspective',
  ] as BlenderMotionModel[],
  matching: ['sad', 'ncc'] as const,
  channels: ['rgb', 'grayscale'] as const,
  maskBlends: ['merge', 'add', 'subtract', 'multiply'] as const,
  operators: [
    'addTrack',
    'deleteTrack',
    'addMarker',
    'clearTrackPath',
    'copyTrack',
    'joinTracks',
    'averageTracks',
    'filterTracks',
    'refineTrack',
    'solveCamera',
    'setupScene',
    'addMask',
    'addMaskLayer',
    'addMaskPoint',
    'exportTracking',
  ] as const,
};

const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
const num = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v.slice(0, 500) : fallback);
let counter = 0;
export const trackingId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;

export function defaultTracking(): BlenderTracking {
  return {
    clip: {
      source: '',
      frameStart: 1,
      frameEnd: 250,
      startFrame: 1,
      offset: 0,
      proxyEnabled: false,
      proxySizePercent: 50,
      timecode: 'none',
      displayAspect: 1,
      scopes: true,
      metadata: true,
      annotations: [],
    },
    tracks: [],
    activeTrackId: '',
    solve: {
      focalLength: 35,
      principalPoint: [0.5, 0.5],
      distortion: { k1: 0, k2: 0, k3: 0, p1: 0, p2: 0 },
      keyframeA: 1,
      keyframeB: 100,
      tripod: false,
      refineFocal: true,
      refinePrincipalPoint: false,
      refineDistortion: true,
      error: 0,
    },
    sceneSetup: {
      originTrackId: '',
      floorTrackIds: [],
      xAxisTrackId: '',
      yAxisTrackId: '',
      scaleDistance: 1,
      cameraName: 'Tracking Camera',
    },
    stabilization: {
      translationTrackId: '',
      rotationTrackId: '',
      scaleTrackId: '',
      anchorFrame: 1,
      autoscale: true,
      influence: 1,
    },
    masks: [],
  };
}

function normalizeTrack(raw: Partial<BlenderTrack>, index: number): BlenderTrack {
  const markers = (Array.isArray(raw.markers) ? raw.markers : [])
    .slice(0, 4096)
    .map((m) => ({
      frame: Math.round(num(m?.frame, 1)),
      x: clamp(num(m?.x, 0.5), -1, 2),
      y: clamp(num(m?.y, 0.5), -1, 2),
      keyframed: m?.keyframed === true,
      error: clamp(num(m?.error, 0), 0, 1000),
    }))
    .sort((a, b) => a.frame - b.frame);
  return {
    id: str(raw.id) || `track-${index + 1}`,
    name: str(raw.name) || `Track.${String(index + 1).padStart(3, '0')}`,
    markers,
    patternSize: clamp(num(raw.patternSize, 21), 3, 512),
    searchSize: clamp(num(raw.searchSize, 51), 5, 1024),
    motionModel: TRACKING_CATALOGUE.motionModels.includes(raw.motionModel as BlenderMotionModel)
      ? (raw.motionModel as BlenderMotionModel)
      : 'translation',
    matching: raw.matching === 'ncc' ? 'ncc' : 'sad',
    channels: raw.channels === 'rgb' ? 'rgb' : 'grayscale',
    normalize: raw.normalize !== false,
    useMask: raw.useMask === true,
    weight: clamp(num(raw.weight, 1), 0, 10),
    parentObject: str(raw.parentObject),
    selected: raw.selected === true,
  };
}

/** Junk-tolerant, identity-stable normalisation. */
export function normalizeTracking(document: BlenderSceneDocument): BlenderTracking {
  const raw = (document.tracking ?? {}) as Partial<BlenderTracking>;
  const base = defaultTracking();
  const clip = { ...base.clip, ...(raw.clip ?? {}) };
  clip.frameStart = Math.round(num(clip.frameStart, 1));
  clip.frameEnd = Math.max(clip.frameStart, Math.round(num(clip.frameEnd, 250)));
  clip.proxySizePercent = clamp(num(clip.proxySizePercent, 50), 5, 100);
  clip.displayAspect = clamp(num(clip.displayAspect, 1), 0.1, 10);
  clip.annotations = (Array.isArray(clip.annotations) ? clip.annotations : [])
    .slice(0, 256)
    .map((a) => str(a));
  const tracks = (Array.isArray(raw.tracks) ? raw.tracks : [])
    .slice(0, 2048)
    .map((t, i) => normalizeTrack(t as Partial<BlenderTrack>, i));
  const solve = { ...base.solve, ...(raw.solve ?? {}) };
  solve.focalLength = clamp(num(solve.focalLength, 35), 1, 1000);
  solve.principalPoint = [
    clamp(num(solve.principalPoint?.[0], 0.5), 0, 1),
    clamp(num(solve.principalPoint?.[1], 0.5), 0, 1),
  ];
  const d = { ...base.solve.distortion, ...(solve.distortion ?? {}) };
  for (const k of ['k1', 'k2', 'k3', 'p1', 'p2'] as const) d[k] = clamp(num(d[k], 0), -2, 2);
  solve.distortion = d;
  const masks = (Array.isArray(raw.masks) ? raw.masks : []).slice(0, 256).map((m, mi) => ({
    id: str(m?.id) || `mask-${mi + 1}`,
    name: str(m?.name) || `Mask.${String(mi + 1).padStart(3, '0')}`,
    layers: (Array.isArray(m?.layers) ? m.layers : []).slice(0, 64).map((l, li) => ({
      id: str(l?.id) || `mask-layer-${mi + 1}-${li + 1}`,
      name: str(l?.name) || `Layer ${li + 1}`,
      blend: (TRACKING_CATALOGUE.maskBlends as readonly string[]).includes(l?.blend)
        ? l.blend
        : 'merge',
      opacity: clamp(num(l?.opacity, 1), 0, 1),
      invert: l?.invert === true,
      points: (Array.isArray(l?.points) ? l.points : []).slice(0, 1024).map((pt) => ({
        x: clamp(num(pt?.x, 0.5), -1, 2),
        y: clamp(num(pt?.y, 0.5), -1, 2),
        featherX: clamp(num(pt?.featherX, 0.5), -1, 2),
        featherY: clamp(num(pt?.featherY, 0.5), -1, 2),
        parentTrackId: str(pt?.parentTrackId),
      })),
      keyframes: (Array.isArray(l?.keyframes) ? l.keyframes : []).slice(0, 1024).map((k) => ({
        frame: Math.round(num(k?.frame, 1)),
        points: (Array.isArray(k?.points) ? k.points : []).slice(0, 1024).map((pt) => ({
          x: clamp(num(pt?.x, 0.5), -1, 2),
          y: clamp(num(pt?.y, 0.5), -1, 2),
          featherX: clamp(num(pt?.featherX, 0.5), -1, 2),
          featherY: clamp(num(pt?.featherY, 0.5), -1, 2),
          parentTrackId: str(pt?.parentTrackId),
        })),
      })),
    })) as BlenderMaskLayer[],
  }));
  const tracking: BlenderTracking = {
    clip,
    tracks,
    activeTrackId: tracks.some((t) => t.id === raw.activeTrackId)
      ? (raw.activeTrackId as string)
      : (tracks[0]?.id ?? ''),
    solve,
    sceneSetup: { ...base.sceneSetup, ...(raw.sceneSetup ?? {}) },
    stabilization: {
      ...base.stabilization,
      ...(raw.stabilization ?? {}),
      influence: clamp(num(raw.stabilization?.influence, 1), 0, 1),
    },
    masks,
  };
  document.tracking = tracking;
  return tracking;
}

/* ---------- pattern matching ---------- */

/** Sum of absolute differences between two equal-length patches. */
export function patchSad(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (!n) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs((a[i] ?? 0) - (b[i] ?? 0));
  return sum / n;
}

/** Normalised cross-correlation in [-1, 1]; 1 is identical. */
export function patchNcc(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (!n) return -1;
  const mean = (v: number[]) => v.slice(0, n).reduce((s, x) => s + x, 0) / n;
  const ma = mean(a);
  const mb = mean(b);
  let numSum = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = (a[i] ?? 0) - ma;
    const xb = (b[i] ?? 0) - mb;
    numSum += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  if (!da || !db) return ma === mb ? 1 : -1;
  return numSum / Math.sqrt(da * db);
}

/** Best match of `pattern` (pw×ph) inside `image` (iw×ih) within a
 * search window around (cx, cy). Returns centre + score. */
export function searchPattern(
  image: number[],
  iw: number,
  ih: number,
  pattern: number[],
  pw: number,
  ph: number,
  cx: number,
  cy: number,
  searchRadius: number,
  matching: 'sad' | 'ncc',
): { x: number; y: number; score: number } {
  let best = { x: cx, y: cy, score: matching === 'sad' ? Infinity : -Infinity };
  const hw = Math.floor(pw / 2);
  const hh = Math.floor(ph / 2);
  for (
    let y = Math.max(hh, cy - searchRadius);
    y <= Math.min(ih - 1 - hh, cy + searchRadius);
    y++
  ) {
    for (
      let x = Math.max(hw, cx - searchRadius);
      x <= Math.min(iw - 1 - hw, cx + searchRadius);
      x++
    ) {
      const patch: number[] = [];
      for (let py = 0; py < ph; py++)
        for (let px = 0; px < pw; px++) patch.push(image[(y - hh + py) * iw + (x - hw + px)] ?? 0);
      const score = matching === 'sad' ? patchSad(pattern, patch) : patchNcc(pattern, patch);
      if (matching === 'sad' ? score < best.score : score > best.score) best = { x, y, score };
    }
  }
  return best;
}

/* ---------- motion fits ---------- */

export type Point = { x: number; y: number };
export interface MotionFit {
  model: BlenderMotionModel;
  /** Row-major 3×3 transform mapping source → destination. */
  matrix: number[];
  meanError: number;
  maxError: number;
}

export function applyMatrix(m: number[], p: Point): Point {
  const w = (m[6] ?? 0) * p.x + (m[7] ?? 0) * p.y + (m[8] ?? 1);
  return {
    x: ((m[0] ?? 1) * p.x + (m[1] ?? 0) * p.y + (m[2] ?? 0)) / w,
    y: ((m[3] ?? 0) * p.x + (m[4] ?? 1) * p.y + (m[5] ?? 0)) / w,
  };
}

function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i] ?? 0]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++)
      if (Math.abs(m[r]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = r;
    if (Math.abs(m[pivot]?.[col] ?? 0) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot] as number[], m[col] as number[]];
    const div = m[col]?.[col] ?? 1;
    for (let j = col; j <= n; j++) (m[col] as number[])[j] = (m[col]?.[j] ?? 0) / div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = m[r]?.[col] ?? 0;
      for (let j = col; j <= n; j++)
        (m[r] as number[])[j] = (m[r]?.[j] ?? 0) - factor * (m[col]?.[j] ?? 0);
    }
  }
  return m.map((row) => row[n] ?? 0);
}

function leastSquares(rows: number[][], rhs: number[]): number[] | null {
  const n = rows[0]?.length ?? 0;
  const ata = Array.from({ length: n }, () => new Array(n).fill(0));
  const atb = new Array(n).fill(0);
  rows.forEach((row, i) => {
    for (let a = 0; a < n; a++) {
      atb[a] += (row[a] ?? 0) * (rhs[i] ?? 0);
      for (let b = 0; b < n; b++) ata[a]![b] += (row[a] ?? 0) * (row[b] ?? 0);
    }
  });
  return solveLinear(ata, atb);
}

/** Fit a motion model mapping src points onto dst points. */
export function fitMotion(model: BlenderMotionModel, src: Point[], dst: Point[]): MotionFit {
  const n = Math.min(src.length, dst.length);
  const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (!n) return { model, matrix: identity, meanError: 0, maxError: 0 };
  let matrix = identity;
  if (model === 'translation') {
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < n; i++) {
      dx += (dst[i]?.x ?? 0) - (src[i]?.x ?? 0);
      dy += (dst[i]?.y ?? 0) - (src[i]?.y ?? 0);
    }
    matrix = [1, 0, dx / n, 0, 1, dy / n, 0, 0, 1];
  } else if (model === 'translationRotation' || model === 'translationScale') {
    // Similarity fit (rotation+uniform scale); translationScale keeps
    // the same solver, Blender constrains rotation there in the UI.
    const rows: number[][] = [];
    const rhs: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = src[i] as Point;
      const d = dst[i] as Point;
      rows.push([s.x, -s.y, 1, 0]);
      rhs.push(d.x);
      rows.push([s.y, s.x, 0, 1]);
      rhs.push(d.y);
    }
    const sol = leastSquares(rows, rhs);
    if (sol)
      matrix = [
        sol[0] ?? 1,
        -(sol[1] ?? 0),
        sol[2] ?? 0,
        sol[1] ?? 0,
        sol[0] ?? 1,
        sol[3] ?? 0,
        0,
        0,
        1,
      ];
  } else if (model === 'affine') {
    const rows: number[][] = [];
    const rhs: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = src[i] as Point;
      const d = dst[i] as Point;
      rows.push([s.x, s.y, 1, 0, 0, 0]);
      rhs.push(d.x);
      rows.push([0, 0, 0, s.x, s.y, 1]);
      rhs.push(d.y);
    }
    const sol = leastSquares(rows, rhs);
    if (sol)
      matrix = [
        sol[0] ?? 1,
        sol[1] ?? 0,
        sol[2] ?? 0,
        sol[3] ?? 0,
        sol[4] ?? 1,
        sol[5] ?? 0,
        0,
        0,
        1,
      ];
  } else {
    const rows: number[][] = [];
    const rhs: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = src[i] as Point;
      const d = dst[i] as Point;
      rows.push([s.x, s.y, 1, 0, 0, 0, -d.x * s.x, -d.x * s.y]);
      rhs.push(d.x);
      rows.push([0, 0, 0, s.x, s.y, 1, -d.y * s.x, -d.y * s.y]);
      rhs.push(d.y);
    }
    const sol = leastSquares(rows, rhs);
    if (sol) matrix = [...sol.slice(0, 8), 1];
  }
  let sum = 0;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const p = applyMatrix(matrix, src[i] as Point);
    const err = Math.hypot(p.x - (dst[i]?.x ?? 0), p.y - (dst[i]?.y ?? 0));
    sum += err;
    max = Math.max(max, err);
  }
  return { model, matrix, meanError: sum / n, maxError: max };
}

/* ---------- distortion / solve ---------- */

export interface Distortion {
  k1: number;
  k2: number;
  k3: number;
  p1: number;
  p2: number;
}

/** Brown–Conrady distortion of a normalised point about the centre. */
export function distortPoint(p: Point, d: Distortion, centre: Point = { x: 0.5, y: 0.5 }): Point {
  const x = p.x - centre.x;
  const y = p.y - centre.y;
  const r2 = x * x + y * y;
  const radial = 1 + d.k1 * r2 + d.k2 * r2 * r2 + d.k3 * r2 * r2 * r2;
  return {
    x: centre.x + x * radial + 2 * d.p1 * x * y + d.p2 * (r2 + 2 * x * x),
    y: centre.y + y * radial + d.p1 * (r2 + 2 * y * y) + 2 * d.p2 * x * y,
  };
}

/** Iterative inverse of distortPoint. */
export function undistortPoint(p: Point, d: Distortion, centre: Point = { x: 0.5, y: 0.5 }): Point {
  let guess = { ...p };
  for (let i = 0; i < 20; i++) {
    const distorted = distortPoint(guess, d, centre);
    const dx = p.x - distorted.x;
    const dy = p.y - distorted.y;
    guess = { x: guess.x + dx, y: guess.y + dy };
    if (Math.hypot(dx, dy) < 1e-10) break;
  }
  return guess;
}

export function markerAt(track: BlenderTrack, frame: number): Point | null {
  const markers = track.markers;
  if (!markers.length) return null;
  if (frame <= (markers[0]?.frame ?? 0)) return markers[0] as Point;
  const last = markers[markers.length - 1] as BlenderTrack['markers'][number];
  if (frame >= last.frame) return last;
  for (let i = 1; i < markers.length; i++) {
    const b = markers[i] as BlenderTrack['markers'][number];
    if (frame <= b.frame) {
      const a = markers[i - 1] as BlenderTrack['markers'][number];
      const t = (frame - a.frame) / Math.max(1, b.frame - a.frame);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
  }
  return last;
}

export interface SolveReadout {
  trackCount: number;
  markerCount: number;
  meanError: number;
  maxError: number;
  coverage: number;
  keyframeSpan: number;
  warnings: string[];
}

/** Solve readout: marker error stats + inter-keyframe motion fit
 * residual under each track's model, coverage and warnings. */
export function solveReadout(tracking: BlenderTracking): SolveReadout {
  const warnings: string[] = [];
  let markerCount = 0;
  let errSum = 0;
  let errMax = 0;
  const frames = new Set<number>();
  for (const track of tracking.tracks) {
    for (const m of track.markers) {
      markerCount++;
      errSum += m.error;
      errMax = Math.max(errMax, m.error);
      frames.add(m.frame);
    }
  }
  const { keyframeA, keyframeB } = tracking.solve;
  const src: Point[] = [];
  const dst: Point[] = [];
  for (const track of tracking.tracks) {
    const a = markerAt(track, keyframeA);
    const b = markerAt(track, keyframeB);
    if (a && b && track.markers.length > 1) {
      src.push(a);
      dst.push(b);
    }
  }
  const fit = src.length >= 2 ? fitMotion('affine', src, dst) : null;
  const meanError = markerCount ? errSum / markerCount : (fit?.meanError ?? 0);
  if (tracking.tracks.length < 8 && !tracking.solve.tripod)
    warnings.push('Fewer than 8 tracks: camera solve is under-constrained.');
  if (Math.abs(keyframeB - keyframeA) < 10)
    warnings.push('Solve keyframes are close together: weak parallax.');
  if (!tracking.clip.source) warnings.push('No movie clip opened.');
  const range = Math.max(1, tracking.clip.frameEnd - tracking.clip.frameStart + 1);
  return {
    trackCount: tracking.tracks.length,
    markerCount,
    meanError,
    maxError: Math.max(errMax, fit?.maxError ?? 0),
    coverage: clamp(frames.size / range, 0, 1),
    keyframeSpan: Math.abs(keyframeB - keyframeA),
    warnings,
  };
}

/* ---------- stabilization ---------- */

export interface StabilizationTransform {
  dx: number;
  dy: number;
  rotation: number;
  scale: number;
  autoscaleFactor: number;
}

/** Transform that holds the anchor-frame position steady at `frame`. */
export function stabilizationAt(tracking: BlenderTracking, frame: number): StabilizationTransform {
  const s = tracking.stabilization;
  const byId = (id: string) => tracking.tracks.find((t) => t.id === id);
  const trans = byId(s.translationTrackId) ?? tracking.tracks[0];
  let dx = 0;
  let dy = 0;
  if (trans) {
    const anchor = markerAt(trans, s.anchorFrame);
    const current = markerAt(trans, frame);
    if (anchor && current) {
      dx = (anchor.x - current.x) * s.influence;
      dy = (anchor.y - current.y) * s.influence;
    }
  }
  let rotation = 0;
  let scale = 1;
  const rot = byId(s.rotationTrackId);
  const scaleTrack = byId(s.scaleTrackId);
  const pair = (t: BlenderTrack | undefined) => {
    if (!t || !trans || t === trans) return null;
    const a1 = markerAt(trans, s.anchorFrame);
    const a2 = markerAt(t, s.anchorFrame);
    const b1 = markerAt(trans, frame);
    const b2 = markerAt(t, frame);
    if (!a1 || !a2 || !b1 || !b2) return null;
    return { a1, a2, b1, b2 };
  };
  const rp = pair(rot);
  if (rp) {
    const angA = Math.atan2(rp.a2.y - rp.a1.y, rp.a2.x - rp.a1.x);
    const angB = Math.atan2(rp.b2.y - rp.b1.y, rp.b2.x - rp.b1.x);
    rotation = (angA - angB) * s.influence;
  }
  const sp = pair(scaleTrack);
  if (sp) {
    const lenA = Math.hypot(sp.a2.x - sp.a1.x, sp.a2.y - sp.a1.y);
    const lenB = Math.hypot(sp.b2.x - sp.b1.x, sp.b2.y - sp.b1.y);
    if (lenB > 1e-9) scale = 1 + (lenA / lenB - 1) * s.influence;
  }
  const autoscaleFactor = s.autoscale ? 1 + Math.min(0.5, Math.abs(dx) + Math.abs(dy)) * 2 : 1;
  return { dx, dy, rotation, scale, autoscaleFactor };
}

/* ---------- masks ---------- */

function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] as Point;
    const b = polygon[j] as Point;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Mask value 0..1 at a normalised point: spline polygon with feather
 * falloff (mean feather distance), layers blended in order. Points
 * parented to tracks offset by the track's motion from its first
 * marker. */
export function maskValueAt(
  tracking: BlenderTracking,
  maskId: string,
  frame: number,
  p: Point,
): number {
  const mask = tracking.masks.find((m) => m.id === maskId) ?? tracking.masks[0];
  if (!mask) return 0;
  let value = 0;
  for (const layer of mask.layers) {
    const keyframed = [...layer.keyframes].sort((a, b) => a.frame - b.frame);
    const source = keyframed.filter((k) => k.frame <= frame).pop()?.points ?? layer.points;
    const polygon = source.map((pt) => {
      if (!pt.parentTrackId) return { x: pt.x, y: pt.y };
      const track = tracking.tracks.find((t) => t.id === pt.parentTrackId);
      const first = track?.markers[0];
      const current = track ? markerAt(track, frame) : null;
      if (!first || !current) return { x: pt.x, y: pt.y };
      return { x: pt.x + current.x - first.x, y: pt.y + current.y - first.y };
    });
    if (polygon.length < 3) continue;
    const feather =
      source.reduce((s, pt) => s + Math.hypot(pt.featherX - pt.x, pt.featherY - pt.y), 0) /
      source.length;
    const inside = pointInPolygon(p, polygon);
    let edge = Infinity;
    for (let i = 0; i < polygon.length; i++)
      edge = Math.min(
        edge,
        distanceToSegment(p, polygon[i] as Point, polygon[(i + 1) % polygon.length] as Point),
      );
    let layerValue: number;
    if (feather < 1e-6) layerValue = inside ? 1 : 0;
    else {
      const signed = inside ? edge : -edge;
      layerValue = clamp(0.5 + signed / (2 * feather), 0, 1);
    }
    if (layer.invert) layerValue = 1 - layerValue;
    layerValue *= layer.opacity;
    if (layer.blend === 'merge') value = Math.max(value, layerValue);
    else if (layer.blend === 'add') value = clamp(value + layerValue, 0, 1);
    else if (layer.blend === 'subtract') value = clamp(value - layerValue, 0, 1);
    else value = value * layerValue;
  }
  return value;
}

export function maskCoverage(
  tracking: BlenderTracking,
  maskId: string,
  frame: number,
  grid = 32,
): number {
  const n = clamp(Math.round(grid), 4, 128);
  let sum = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      sum += maskValueAt(tracking, maskId, frame, { x: (x + 0.5) / n, y: (y + 0.5) / n });
  return sum / (n * n);
}

/* ---------- export / import ---------- */

export function exportTracking(tracking: BlenderTracking): { json: string; usd: string } {
  const json = JSON.stringify(
    {
      clip: tracking.clip,
      solve: tracking.solve,
      tracks: tracking.tracks.map((t) => ({
        name: t.name,
        markers: t.markers,
        parentObject: t.parentObject,
      })),
      masks: tracking.masks,
    },
    null,
    2,
  );
  const lines = [
    '#usda 1.0',
    `def Camera "${tracking.sceneSetup.cameraName.replace(/\W+/g, '_')}"`,
    '{',
    `    float focalLength = ${tracking.solve.focalLength}`,
    '}',
  ];
  for (const track of tracking.tracks) {
    lines.push(`def Xform "${track.name.replace(/\W+/g, '_')}"`, '{');
    for (const m of track.markers)
      lines.push(`    # frame ${m.frame}: (${m.x.toFixed(6)}, ${m.y.toFixed(6)})`);
    lines.push('}');
  }
  return { json, usd: lines.join('\n') };
}

export function importTracking(document: BlenderSceneDocument, json: string): number {
  const parsed = JSON.parse(json) as Partial<BlenderTracking>;
  document.tracking = parsed as BlenderTracking;
  const tracking = normalizeTracking(document);
  return tracking.tracks.length;
}
