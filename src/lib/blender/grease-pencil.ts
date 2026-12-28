import type {
  BlenderGreasePencil,
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
  GreasePencilBrush,
  GreasePencilBrushKind,
  GreasePencilFrame,
  GreasePencilLayer,
  GreasePencilMaterial,
  GreasePencilPoint,
  GreasePencilStroke,
  Vec2,
  Vec3,
} from './scene-types';
import { identityTransform } from './scene-types';

/** Grease Pencil 2D core (slice 36, §14; contract
 * docs/plans/blender-grease-pencil.md). Pure + deterministic:
 * server operators mutate the document, the panel/viewport echo
 * evaluateGreasePencil with the same engine. */

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Seeded hash in [0,1), same family as particles/geometry nodes. */
function seeded(seed: number, index: number, salt: number): number {
  let h = (seed * 374761393 + index * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export const GREASE_PENCIL_BRUSHES: GreasePencilBrushKind[] = [
  'pencil',
  'pen',
  'ink',
  'marker',
  'airbrush',
  'chalk',
  'fill',
  'eraserPoint',
  'eraserStroke',
  'eraserSoft',
];

export function defaultGreasePencilBrush(kind: GreasePencilBrushKind): GreasePencilBrush {
  const base: GreasePencilBrush = {
    kind,
    radius: 0.05,
    strength: 1,
    hardness: 0.8,
    aspect: 1,
    angle: 0,
    jitter: 0,
    stabilizer: 0,
    pressureCurve: 1,
    seed: 0,
  };
  if (kind === 'pencil')
    return { ...base, radius: 0.03, strength: 0.7, hardness: 0.5, jitter: 0.2 };
  if (kind === 'pen') return { ...base, radius: 0.02, hardness: 1 };
  if (kind === 'ink') return { ...base, radius: 0.04, stabilizer: 0.5 };
  if (kind === 'marker') return { ...base, radius: 0.08, strength: 0.6, aspect: 0.4, angle: 0.6 };
  if (kind === 'airbrush')
    return { ...base, radius: 0.15, strength: 0.3, hardness: 0.1, jitter: 0.6 };
  if (kind === 'chalk') return { ...base, radius: 0.06, strength: 0.8, hardness: 0.3, jitter: 0.8 };
  if (kind === 'fill') return { ...base, radius: 0.1 };
  return { ...base, radius: 0.1 };
}

export function defaultGreasePencilMaterial(name = 'Material'): GreasePencilMaterial {
  return {
    id: nextId('gp-material'),
    name,
    stroke: { show: true, color: [0, 0, 0], alpha: 1, style: 'solid' },
    fill: {
      show: true,
      color: [0.8, 0.2, 0.2],
      alpha: 1,
      style: 'solid',
      hatchAngle: Math.PI / 4,
      hatchSpacing: 0.1,
    },
    holdout: false,
    selfOverlap: true,
  };
}

function strokeFromPoints(
  points: Vec3[],
  materialId: string,
  options: { cyclic?: boolean; fill?: boolean; radius?: number } = {},
): GreasePencilStroke {
  return {
    id: nextId('gp-stroke'),
    materialId,
    cyclic: options.cyclic ?? false,
    caps: 'round',
    fill: options.fill ?? false,
    depthOrder: 0,
    points: points.map((co, i) => ({
      co,
      radius: options.radius ?? 0.05,
      opacity: 1,
      rotation: 0,
      uv: [points.length > 1 ? i / (points.length - 1) : 0, 0] as Vec2,
      pressure: 1,
    })),
  };
}

export type GreasePencilPreset = 'blank' | 'stroke' | 'monkey' | 'lineArt';

export function defaultGreasePencil(preset: GreasePencilPreset = 'blank'): BlenderGreasePencil {
  const material = defaultGreasePencilMaterial();
  const strokes: GreasePencilStroke[] = [];
  if (preset === 'stroke') {
    strokes.push(
      strokeFromPoints(
        [
          [-1, 0, 0],
          [-0.3, 0.6, 0],
          [0.4, 0.2, 0],
          [1, 0.8, 0],
        ],
        material.id,
      ),
    );
  } else if (preset === 'monkey') {
    // Stylised Suzanne outline: head ring + ears + muzzle.
    const ring = (cx: number, cy: number, r: number, n = 24): Vec3[] =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9, 0] as Vec3;
      });
    strokes.push(strokeFromPoints(ring(0, 0, 1), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(-1.05, 0.35, 0.35, 16), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(1.05, 0.35, 0.35, 16), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(0, -0.35, 0.5, 20), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(-0.35, 0.35, 0.12, 12), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(0.35, 0.35, 0.12, 12), material.id, { cyclic: true }));
  }
  const layer: GreasePencilLayer = {
    id: nextId('gp-layer'),
    name: 'Lines',
    hide: false,
    lock: false,
    opacity: 1,
    blendMode: 'regular',
    maskLayerIds: [],
    invertMask: false,
    parentObjectId: null,
    parentBone: '',
    useInViewLayer: true,
    lineChange: false,
    onionSkin: true,
    frames: [{ frame: 1, type: 'keyframe', strokes }],
  };
  return {
    layers: [layer],
    materials: [material],
    activeLayerId: layer.id,
    activeMaterialId: material.id,
    drawSettings: {
      placement: 'view',
      depthOrder: 0,
      alignToView: true,
      addCaps: true,
      autoMerge: 0,
      pinMaterial: false,
    },
    onion: {
      use: true,
      before: 2,
      after: 2,
      colorBefore: [0.2, 0.6, 0.2],
      colorAfter: [0.2, 0.2, 0.8],
      opacity: 0.5,
      ghostTypes: ['keyframe', 'breakdown', 'extreme'],
    },
  };
}

export const GREASE_PENCIL_CATALOGUE = {
  brushes: GREASE_PENCIL_BRUSHES,
  presets: ['blank', 'stroke', 'monkey', 'lineArt'] as GreasePencilPreset[],
  blendModes: ['regular', 'multiply', 'add', 'subtract', 'divide'],
  placements: ['view', 'cursor', 'surface', 'origin'],
  strokeStyles: ['solid', 'texture', 'dots', 'dashes'],
  fillStyles: ['solid', 'gradient', 'texture', 'hatch'],
  // Stated status: Line Art needs the slice-37 modifier.
  lineArtStatus: 'deferred-slice-37',
};

export function normalizeGreasePencil(object: BlenderObject): BlenderGreasePencil {
  if (!object.greasePencil) object.greasePencil = defaultGreasePencil('blank');
  const data = object.greasePencil;
  if (!Array.isArray(data.layers) || data.layers.length === 0)
    data.layers = defaultGreasePencil('blank').layers;
  if (!Array.isArray(data.materials) || data.materials.length === 0)
    data.materials = [defaultGreasePencilMaterial()];
  for (const layer of data.layers) {
    layer.frames = (layer.frames ?? []).sort((a, b) => a.frame - b.frame);
    layer.maskLayerIds = layer.maskLayerIds ?? [];
    layer.opacity = clamp(layer.opacity ?? 1, 0, 1);
  }
  if (!data.layers.some((l) => l.id === data.activeLayerId))
    data.activeLayerId = data.layers[0]?.id ?? '';
  if (!data.materials.some((m) => m.id === data.activeMaterialId))
    data.activeMaterialId = data.materials[0]?.id ?? '';
  return data;
}

export function greasePencilObjects(document: BlenderSceneDocument): BlenderObject[] {
  return document.objects.filter((o) => o.kind === 'greasePencil');
}

function activeLayer(data: BlenderGreasePencil, layerId?: string): GreasePencilLayer {
  const layer = data.layers.find((l) => l.id === (layerId ?? data.activeLayerId)) ?? data.layers[0];
  if (!layer) throw new Error('Grease pencil has no layers');
  return layer;
}

/** Frame at `frame`: exact key, else the latest key at/before it
 * (hold), else the first key. Drawing targets this frame. */
function frameAt(layer: GreasePencilLayer, frame: number): GreasePencilFrame {
  let current = layer.frames[0];
  for (const key of layer.frames) {
    if (key.frame <= frame) current = key;
    else break;
  }
  if (!current) {
    current = { frame, type: 'keyframe', strokes: [] };
    layer.frames.push(current);
  }
  return current;
}

function ensureFrame(layer: GreasePencilLayer, frame: number): GreasePencilFrame {
  let key = layer.frames.find((f) => f.frame === frame);
  if (!key) {
    const source = frameAt(layer, frame);
    key = {
      frame,
      type: 'keyframe',
      strokes: structuredClone(source.strokes),
    };
    layer.frames.push(key);
    layer.frames.sort((a, b) => a.frame - b.frame);
  }
  return key;
}

export interface DrawSample {
  co: Vec3;
  pressure?: number | undefined;
}

/** Brush dab interpolation: resample the input polyline at dab
 * spacing (radius × hardness factor), apply stabilizer smoothing
 * (exponential pull toward the raw path), seeded jitter, pressure
 * curve, aspect/angle point rotation. Deterministic per seed. */
export function drawStrokePoints(
  samples: DrawSample[],
  brush: GreasePencilBrush,
): GreasePencilPoint[] {
  if (samples.length === 0) return [];
  const spacing = Math.max(0.001, brush.radius * (0.25 + brush.hardness * 0.75));
  const raw: DrawSample[] = [samples[0] as DrawSample];
  let carry = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1] as DrawSample;
    const b = samples[i] as DrawSample;
    const segment = dist(a.co, b.co);
    let travelled = spacing - carry;
    while (travelled <= segment && segment > 0) {
      const t = travelled / segment;
      raw.push({
        co: lerp3(a.co, b.co, t),
        pressure: lerp(a.pressure ?? 1, b.pressure ?? 1, t),
      });
      travelled += spacing;
    }
    carry = segment - (travelled - spacing);
  }
  const last = samples[samples.length - 1] as DrawSample;
  if (dist(raw[raw.length - 1]?.co ?? last.co, last.co) > spacing * 0.25) raw.push(last);

  const stabilizer = clamp(brush.stabilizer, 0, 0.95);
  let smoothed = raw[0]?.co ?? last.co;
  return raw.map((sample, i) => {
    smoothed = lerp3(smoothed, sample.co, 1 - stabilizer);
    const jitterAmount = brush.jitter * brush.radius;
    const co: Vec3 = [
      smoothed[0] + (seeded(brush.seed, i, 1) - 0.5) * 2 * jitterAmount,
      smoothed[1] + (seeded(brush.seed, i, 2) - 0.5) * 2 * jitterAmount,
      smoothed[2] + (seeded(brush.seed, i, 3) - 0.5) * 2 * jitterAmount,
    ];
    const pressure = clamp(sample.pressure ?? 1, 0, 1) ** Math.max(0.05, brush.pressureCurve);
    return {
      co,
      radius: Math.max(0.0005, brush.radius * pressure * clamp(brush.aspect, 0.05, 4)),
      opacity: clamp(brush.strength * (0.35 + 0.65 * pressure), 0, 1),
      rotation: brush.angle,
      uv: [raw.length > 1 ? i / (raw.length - 1) : 0, 0] as Vec2,
      pressure,
    };
  });
}

function pointInPolygon(point: Vec3, polygon: Vec3[]): boolean {
  // Project onto the polygon's dominant plane (drop smallest extent).
  const extents = [0, 1, 2].map((axis) => {
    const values = polygon.map((p) => p[axis] as number);
    return Math.max(...values) - Math.min(...values);
  });
  const drop = extents.indexOf(Math.min(...extents));
  const axes = [0, 1, 2].filter((axis) => axis !== drop);
  const x = point[axes[0] as number] as number;
  const y = point[axes[1] as number] as number;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]?.[axes[0] as number] as number;
    const yi = polygon[i]?.[axes[1] as number] as number;
    const xj = polygon[j]?.[axes[0] as number] as number;
    const yj = polygon[j]?.[axes[1] as number] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export interface FillOptions {
  /** Max endpoint gap treated as closed (leakage tolerance). */
  threshold: number;
  extend: number;
  /** Dilate (+) / erode (−) the region about its centroid. */
  dilate: number;
  invert: boolean;
  unoccluded: boolean;
  transparentAreas: boolean;
  leakageFix: boolean;
}

export const defaultFillOptions = (): FillOptions => ({
  threshold: 0.25,
  extend: 0,
  dilate: 0,
  invert: false,
  unoccluded: false,
  transparentAreas: false,
  leakageFix: true,
});

export interface FillResult {
  stroke: GreasePencilStroke | null;
  leakage: boolean;
  message: string;
}

/** Fill flood: finds the smallest stroke-enclosed region containing
 * the seed point and emits it as a fill stroke. Open strokes whose
 * endpoint gap is within threshold close virtually; a seed in no
 * enclosed region is leakage (reported, nothing created unless
 * leakageFix synthesises a boundary circle of radius extend). */
export function fillRegion(
  strokes: GreasePencilStroke[],
  seed: Vec3,
  materialId: string,
  options: FillOptions,
): FillResult {
  const candidates = strokes
    .filter((s) => !s.fill && s.points.length >= 3)
    .map((s) => {
      const points = s.points.map((p) => p.co);
      const gap = dist(points[0] as Vec3, points[points.length - 1] as Vec3);
      return { stroke: s, points, closed: s.cyclic || gap <= options.threshold };
    })
    .filter((c) => c.closed && pointInPolygon(seed, c.points) !== options.invert)
    .sort((a, b) => polygonArea(a.points) - polygonArea(b.points));
  const chosen = options.unoccluded ? candidates[candidates.length - 1] : candidates[0];
  if (!chosen) {
    if (options.leakageFix && options.extend > 0) {
      const circle: Vec3[] = Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return [
          seed[0] + Math.cos(a) * options.extend,
          seed[1] + Math.sin(a) * options.extend,
          seed[2],
        ];
      });
      return {
        stroke: { ...strokeFromPoints(circle, materialId, { cyclic: true, fill: true }) },
        leakage: true,
        message: 'Leakage: no enclosed region; boundary synthesised from extend radius',
      };
    }
    return { stroke: null, leakage: true, message: 'Leakage: seed is not inside a closed stroke' };
  }
  const centroid = chosen.points
    .reduce<Vec3>((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0])
    .map((v) => v / chosen.points.length) as Vec3;
  const scale = 1 + options.dilate + options.extend * 0.1;
  const points = chosen.points.map((p) => lerp3(centroid, p, scale));
  const stroke = strokeFromPoints(points, materialId, { cyclic: true, fill: true });
  if (options.transparentAreas)
    stroke.points.forEach((p) => {
      p.opacity = 0.5;
    });
  return { stroke, leakage: false, message: 'Filled enclosed region' };
}

function polygonArea(points: Vec3[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as Vec3;
    const b = points[(i + 1) % points.length] as Vec3;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area / 2);
}

/** Eraser: point removes points in radius (splitting strokes),
 * stroke removes whole strokes touched, soft fades opacity. */
function eraseStrokes(
  strokes: GreasePencilStroke[],
  centre: Vec3,
  brush: GreasePencilBrush,
): GreasePencilStroke[] {
  if (brush.kind === 'eraserStroke')
    return strokes.filter((s) => !s.points.some((p) => dist(p.co, centre) <= brush.radius));
  if (brush.kind === 'eraserSoft') {
    for (const stroke of strokes)
      for (const point of stroke.points) {
        const d = dist(point.co, centre);
        if (d < brush.radius)
          point.opacity = clamp(point.opacity - brush.strength * (1 - d / brush.radius), 0, 1);
      }
    return strokes.filter((s) => s.points.some((p) => p.opacity > 0.01));
  }
  const result: GreasePencilStroke[] = [];
  for (const stroke of strokes) {
    let run: GreasePencilPoint[] = [];
    const flush = () => {
      if (run.length >= 2) result.push({ ...stroke, id: nextId('gp-stroke'), points: run });
      run = [];
    };
    for (const point of stroke.points) {
      if (dist(point.co, centre) <= brush.radius) flush();
      else run.push(point);
    }
    flush();
  }
  return result;
}

/** Adaptive simplify (Douglas–Peucker in 3D). */
export function simplifyStroke(stroke: GreasePencilStroke, tolerance: number): GreasePencilStroke {
  const points = stroke.points;
  if (points.length <= 2) return stroke;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const recurse = (start: number, end: number) => {
    const a = points[start]?.co as Vec3;
    const b = points[end]?.co as Vec3;
    let maxDistance = 0;
    let index = -1;
    for (let i = start + 1; i < end; i++) {
      const p = points[i]?.co as Vec3;
      const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const length = Math.hypot(...ab) || 1;
      const cross: Vec3 = [
        (p[1] - a[1]) * ab[2] - (p[2] - a[2]) * ab[1],
        (p[2] - a[2]) * ab[0] - (p[0] - a[0]) * ab[2],
        (p[0] - a[0]) * ab[1] - (p[1] - a[1]) * ab[0],
      ];
      const d = Math.hypot(...cross) / length;
      if (d > maxDistance) {
        maxDistance = d;
        index = i;
      }
    }
    if (index > 0 && maxDistance > tolerance) {
      keep[index] = true;
      recurse(start, index);
      recurse(index, end);
    }
  };
  recurse(0, points.length - 1);
  return { ...stroke, points: points.filter((_, i) => keep[i]) };
}

/** Arc-length resample to `count` points (interpolation pairing). */
export function resampleStroke(stroke: GreasePencilStroke, count: number): GreasePencilPoint[] {
  const points = stroke.points;
  if (points.length === 0 || count <= 0) return [];
  if (points.length === 1)
    return Array.from({ length: count }, () => structuredClone(points[0] as GreasePencilPoint));
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(
      (lengths[i - 1] as number) + dist(points[i - 1]?.co as Vec3, points[i]?.co as Vec3),
    );
  if (stroke.cyclic)
    lengths.push(
      (lengths[lengths.length - 1] as number) +
        dist(points[points.length - 1]?.co as Vec3, points[0]?.co as Vec3),
    );
  const total = lengths[lengths.length - 1] as number;
  const result: GreasePencilPoint[] = [];
  for (let i = 0; i < count; i++) {
    const target = count === 1 ? 0 : (i / (count - 1)) * total;
    let segment = 1;
    while (segment < lengths.length - 1 && (lengths[segment] as number) < target) segment++;
    const a = points[(segment - 1) % points.length] as GreasePencilPoint;
    const b = points[segment % points.length] as GreasePencilPoint;
    const span = (lengths[segment] as number) - (lengths[segment - 1] as number) || 1;
    const t = clamp((target - (lengths[segment - 1] as number)) / span, 0, 1);
    result.push({
      co: lerp3(a.co, b.co, t),
      radius: lerp(a.radius, b.radius, t),
      opacity: lerp(a.opacity, b.opacity, t),
      rotation: lerp(a.rotation, b.rotation, t),
      uv: [lerp(a.uv[0], b.uv[0], t), lerp(a.uv[1], b.uv[1], t)],
      pressure: lerp(a.pressure, b.pressure, t),
    });
  }
  return result;
}

export function interpolateStrokes(
  from: GreasePencilStroke[],
  to: GreasePencilStroke[],
  t: number,
): GreasePencilStroke[] {
  const result: GreasePencilStroke[] = [];
  const paired = Math.min(from.length, to.length);
  for (let i = 0; i < paired; i++) {
    const a = from[i] as GreasePencilStroke;
    const b = to[i] as GreasePencilStroke;
    const count = Math.max(a.points.length, b.points.length, 2);
    const pa = resampleStroke(a, count);
    const pb = resampleStroke(b, count);
    result.push({
      ...structuredClone(t < 0.5 ? a : b),
      points: pa.map((point, j) => {
        const other = pb[j] as GreasePencilPoint;
        return {
          co: lerp3(point.co, other.co, t),
          radius: lerp(point.radius, other.radius, t),
          opacity: lerp(point.opacity, other.opacity, t),
          rotation: lerp(point.rotation, other.rotation, t),
          uv: [lerp(point.uv[0], other.uv[0], t), lerp(point.uv[1], other.uv[1], t)] as Vec2,
          pressure: lerp(point.pressure, other.pressure, t),
        };
      }),
    });
  }
  for (let i = paired; i < from.length; i++) {
    const fading = structuredClone(from[i] as GreasePencilStroke);
    fading.points.forEach((p) => {
      p.opacity *= 1 - t;
    });
    result.push(fading);
  }
  for (let i = paired; i < to.length; i++) {
    const fading = structuredClone(to[i] as GreasePencilStroke);
    fading.points.forEach((p) => {
      p.opacity *= t;
    });
    result.push(fading);
  }
  return result;
}

export interface EvaluatedGreaseStroke {
  stroke: GreasePencilStroke;
  layerId: string;
  color: Vec3;
  opacity: number;
  blendMode: GreasePencilLayer['blendMode'];
  ghost?: 'before' | 'after' | undefined;
  holdout: boolean;
}

export interface GreasePencilEvaluation {
  frame: number;
  strokes: EvaluatedGreaseStroke[];
  ghosts: EvaluatedGreaseStroke[];
  warnings: string[];
}

function layerStrokesAt(layer: GreasePencilLayer, frame: number): GreasePencilStroke[] {
  const before = [...layer.frames].reverse().find((f) => f.frame <= frame);
  const after = layer.frames.find((f) => f.frame > frame);
  if (!before) return structuredClone(after?.strokes ?? []);
  if (!after || before.frame === frame) return structuredClone(before.strokes);
  return interpolateStrokes(
    before.strokes,
    after.strokes,
    (frame - before.frame) / (after.frame - before.frame),
  );
}

export function onionGhostFrames(
  layer: GreasePencilLayer,
  frame: number,
  onion: BlenderGreasePencil['onion'],
): Array<{ key: GreasePencilFrame; side: 'before' | 'after'; distance: number }> {
  if (!onion.use || !layer.onionSkin) return [];
  const eligible = layer.frames.filter(
    (f) => f.frame !== frame && onion.ghostTypes.includes(f.type),
  );
  const before = eligible
    .filter((f) => f.frame < frame)
    .sort((a, b) => b.frame - a.frame)
    .slice(0, Math.max(0, onion.before))
    .map((key, i) => ({ key, side: 'before' as const, distance: i + 1 }));
  const after = eligible
    .filter((f) => f.frame > frame)
    .sort((a, b) => a.frame - b.frame)
    .slice(0, Math.max(0, onion.after))
    .map((key, i) => ({ key, side: 'after' as const, distance: i + 1 }));
  return [...before, ...after];
}

export function evaluateGreasePencil(
  data: BlenderGreasePencil,
  frame: number,
): GreasePencilEvaluation {
  const warnings: string[] = [];
  const materials = new Map(data.materials.map((m) => [m.id, m]));
  const strokes: EvaluatedGreaseStroke[] = [];
  const ghosts: EvaluatedGreaseStroke[] = [];
  const maskPolygons = (layer: GreasePencilLayer): Vec3[][] =>
    layer.maskLayerIds.flatMap((id) => {
      const mask = data.layers.find((l) => l.id === id);
      if (!mask) {
        warnings.push(`Mask layer ${id} not found`);
        return [];
      }
      return layerStrokesAt(mask, frame)
        .filter((s) => s.points.length >= 3)
        .map((s) => s.points.map((p) => p.co));
    });
  for (const layer of data.layers) {
    if (layer.hide || !layer.useInViewLayer) continue;
    const masks = maskPolygons(layer);
    for (const stroke of layerStrokesAt(layer, frame)) {
      const material = materials.get(stroke.materialId);
      const part = stroke.fill ? material?.fill : material?.stroke;
      if (material && part && !part.show) continue;
      if (masks.length > 0) {
        const centroid = stroke.points[0]?.co ?? [0, 0, 0];
        const inside = masks.some((polygon) => pointInPolygon(centroid as Vec3, polygon));
        if (inside === layer.invertMask) continue;
      }
      strokes.push({
        stroke,
        layerId: layer.id,
        color: part?.color ?? [0, 0, 0],
        opacity: clamp(layer.opacity * (part?.alpha ?? 1), 0, 1),
        blendMode: layer.blendMode,
        holdout: material?.holdout ?? false,
      });
    }
    for (const ghost of onionGhostFrames(layer, frame, data.onion)) {
      for (const stroke of ghost.key.strokes) {
        ghosts.push({
          stroke: structuredClone(stroke),
          layerId: layer.id,
          color: ghost.side === 'before' ? data.onion.colorBefore : data.onion.colorAfter,
          opacity: clamp(data.onion.opacity / ghost.distance, 0, 1),
          blendMode: 'regular',
          ghost: ghost.side,
          holdout: false,
        });
      }
    }
  }
  strokes.sort((a, b) => a.stroke.depthOrder - b.stroke.depthOrder);
  return { frame, strokes, ghosts, warnings };
}

/** Ribbon triangle mesh for viewport echo + glTF fallback. Stroke
 * width = point radius; round caps add a fan vertex; dots/dashes
 * skip segments; fill strokes fan-triangulate. Vertex colours ride
 * in sculpt.colors. */
export function greasePencilMesh(
  data: BlenderGreasePencil,
  frame: number,
  includeGhosts = false,
): BlenderMesh {
  const evaluation = evaluateGreasePencil(data, frame);
  const all = includeGhosts ? [...evaluation.ghosts, ...evaluation.strokes] : evaluation.strokes;
  const materials = new Map(data.materials.map((m) => [m.id, m]));
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const colors: Vec3[] = [];
  const push = (co: Vec3, color: Vec3, opacity: number) => {
    vertices.push(co);
    colors.push([
      lerp(1, color[0], opacity),
      lerp(1, color[1], opacity),
      lerp(1, color[2], opacity),
    ]);
    return vertices.length - 1;
  };
  for (const evaluated of all) {
    const { stroke } = evaluated;
    const material = materials.get(stroke.materialId);
    if (stroke.fill) {
      if (stroke.points.length < 3) continue;
      const centroid = stroke.points
        .reduce<Vec3>((acc, p) => [acc[0] + p.co[0], acc[1] + p.co[1], acc[2] + p.co[2]], [0, 0, 0])
        .map((v) => v / stroke.points.length) as Vec3;
      const centre = push(centroid, evaluated.color, evaluated.opacity);
      const ring = stroke.points.map((p) =>
        push(p.co, evaluated.color, evaluated.opacity * p.opacity),
      );
      ring.forEach((vertex, i) => {
        faces.push([centre, vertex, ring[(i + 1) % ring.length] as number]);
      });
      continue;
    }
    const style = material?.stroke.style ?? 'solid';
    const pairs: Array<[number, number]> = [];
    stroke.points.forEach((point, i) => {
      const next = stroke.points[Math.min(i + 1, stroke.points.length - 1)] as GreasePencilPoint;
      const prev = stroke.points[Math.max(i - 1, 0)] as GreasePencilPoint;
      const tangent: Vec3 = [
        next.co[0] - prev.co[0],
        next.co[1] - prev.co[1],
        next.co[2] - prev.co[2],
      ];
      let side: Vec3 = [-tangent[1], tangent[0], 0];
      const length = Math.hypot(...side);
      side = length > 1e-6 ? [side[0] / length, side[1] / length, 0] : [1, 0, 0];
      const r = point.radius;
      pairs.push([
        push(
          [point.co[0] + side[0] * r, point.co[1] + side[1] * r, point.co[2]],
          evaluated.color,
          evaluated.opacity * point.opacity,
        ),
        push(
          [point.co[0] - side[0] * r, point.co[1] - side[1] * r, point.co[2]],
          evaluated.color,
          evaluated.opacity * point.opacity,
        ),
      ]);
    });
    const segmentCount = stroke.cyclic ? pairs.length : pairs.length - 1;
    for (let i = 0; i < segmentCount; i++) {
      if (style === 'dots' && i % 3 !== 0) continue;
      if (style === 'dashes' && i % 4 >= 2) continue;
      const a = pairs[i] as [number, number];
      const b = pairs[(i + 1) % pairs.length] as [number, number];
      faces.push([a[0], a[1], b[1]], [a[0], b[1], b[0]]);
    }
    if (stroke.caps === 'round' && !stroke.cyclic && stroke.points.length > 0) {
      for (const end of [
        stroke.points[0] as GreasePencilPoint,
        stroke.points[stroke.points.length - 1] as GreasePencilPoint,
      ]) {
        const centre = push(end.co, evaluated.color, evaluated.opacity * end.opacity);
        const ring: number[] = [];
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2;
          ring.push(
            push(
              [
                end.co[0] + Math.cos(angle) * end.radius,
                end.co[1] + Math.sin(angle) * end.radius,
                end.co[2],
              ],
              evaluated.color,
              evaluated.opacity * end.opacity,
            ),
          );
        }
        ring.forEach((vertex, i) => {
          faces.push([centre, vertex, ring[(i + 1) % ring.length] as number]);
        });
      }
    }
  }
  return {
    vertices,
    faces,
    shadeSmooth: false,
    sculpt: { mask: vertices.map(() => 0), faceSets: faces.map(() => 0), colors },
  };
}

export function greasePencilStatistics(data: BlenderGreasePencil, frame: number) {
  const evaluation = evaluateGreasePencil(data, frame);
  return {
    layers: data.layers.length,
    materials: data.materials.length,
    keyframes: data.layers.reduce((sum, l) => sum + l.frames.length, 0),
    strokes: evaluation.strokes.length,
    points: evaluation.strokes.reduce((sum, s) => sum + s.stroke.points.length, 0),
    ghosts: evaluation.ghosts.length,
    warnings: evaluation.warnings,
  };
}

export type GreasePencilOperator =
  | 'add'
  | 'draw'
  | 'fill'
  | 'erase'
  | 'select'
  | 'transform'
  | 'extrude'
  | 'subdivide'
  | 'dissolve'
  | 'separate'
  | 'copy'
  | 'paste'
  | 'simplify'
  | 'setPoint'
  | 'setStroke'
  | 'layerAdd'
  | 'layerRemove'
  | 'layerMove'
  | 'layerUpdate'
  | 'materialAdd'
  | 'materialUpdate'
  | 'materialRemove'
  | 'keyframeInsert'
  | 'keyframeDelete'
  | 'keyframeBlank'
  | 'keyframeDuplicate'
  | 'keyframeBreakdown'
  | 'multiframeTransform'
  | 'convertToCurve'
  | 'convertToMesh'
  | 'convertFromObject'
  | 'updateSettings';

export interface GreasePencilOperatorOptions {
  objectId?: string | undefined;
  preset?: GreasePencilPreset | undefined;
  name?: string | undefined;
  frame?: number | undefined;
  layerId?: string | undefined;
  materialId?: string | undefined;
  strokeIds?: string[] | undefined;
  samples?: DrawSample[] | undefined;
  brush?: Partial<GreasePencilBrush> | undefined;
  fill?: Partial<FillOptions> | undefined;
  seedPoint?: Vec3 | undefined;
  translation?: Vec3 | undefined;
  scale?: number | undefined;
  rotationZ?: number | undefined;
  amount?: number | undefined;
  direction?: 'up' | 'down' | undefined;
  layer?: Partial<GreasePencilLayer> | undefined;
  material?: Partial<GreasePencilMaterial> | undefined;
  point?: Partial<GreasePencilPoint> | undefined;
  stroke?: Partial<GreasePencilStroke> | undefined;
  targetFrame?: number | undefined;
  selectedFrames?: number[] | undefined;
  falloff?: number | undefined;
  settings?: Partial<BlenderGreasePencil['drawSettings']> | undefined;
  onion?: Partial<BlenderGreasePencil['onion']> | undefined;
  sourceObjectId?: string | undefined;
}

export interface GreasePencilOperatorResult {
  objectId: string;
  createdObjectId?: string | undefined;
  message: string;
  leakage?: boolean | undefined;
}

function findObject(document: BlenderSceneDocument, objectId?: string): BlenderObject {
  const object = objectId
    ? document.objects.find((o) => o.id === objectId)
    : greasePencilObjects(document)[0];
  if (object?.kind !== 'greasePencil') throw new Error('Grease pencil object not found');
  normalizeGreasePencil(object);
  return object;
}

function selectedStrokes(frame: GreasePencilFrame, ids?: string[]): GreasePencilStroke[] {
  if (ids && ids.length > 0) return frame.strokes.filter((s) => ids.includes(s.id));
  const selected = frame.strokes.filter((s) => s.select);
  return selected.length > 0 ? selected : frame.strokes;
}

function transformStroke(
  stroke: GreasePencilStroke,
  translation: Vec3,
  scale: number,
  rotationZ: number,
) {
  const cos = Math.cos(rotationZ);
  const sin = Math.sin(rotationZ);
  for (const point of stroke.points) {
    const x = point.co[0] * scale;
    const y = point.co[1] * scale;
    point.co = [
      x * cos - y * sin + translation[0],
      x * sin + y * cos + translation[1],
      point.co[2] * scale + translation[2],
    ];
    point.radius *= Math.abs(scale);
  }
}

export function applyGreasePencilOperator(
  document: BlenderSceneDocument,
  operator: GreasePencilOperator,
  options: GreasePencilOperatorOptions = {},
): GreasePencilOperatorResult {
  if (operator === 'add') {
    const preset = options.preset ?? 'blank';
    if (preset === 'lineArt')
      throw new Error('Scene line art is deferred to slice 37 (Line Art modifier)');
    const object: BlenderObject = {
      id: nextId('grease-pencil'),
      name: options.name ?? 'Grease Pencil',
      kind: 'greasePencil',
      greasePencil: defaultGreasePencil(preset),
      transform: identityTransform(),
      color: '#222222',
      visible: true,
    };
    document.objects.push(object);
    return {
      objectId: object.id,
      createdObjectId: object.id,
      message: `Added ${preset} grease pencil`,
    };
  }

  const object = findObject(document, options.objectId);
  const data = object.greasePencil as BlenderGreasePencil;
  const frame = options.frame ?? 1;
  const layer = activeLayer(data, options.layerId);
  const done = (message: string, extra: Partial<GreasePencilOperatorResult> = {}) => ({
    objectId: object.id,
    message,
    ...extra,
  });

  switch (operator) {
    case 'draw': {
      if (layer.lock) throw new Error('Layer is locked');
      const brush = {
        ...defaultGreasePencilBrush(options.brush?.kind ?? 'pencil'),
        ...options.brush,
      };
      const points = drawStrokePoints(options.samples ?? [], brush);
      if (points.length < 2) throw new Error('Draw needs at least two samples');
      const key = ensureFrame(layer, frame);
      const materialId = data.drawSettings.pinMaterial
        ? data.activeMaterialId
        : (options.materialId ?? data.activeMaterialId);
      const stroke: GreasePencilStroke = {
        id: nextId('gp-stroke'),
        materialId,
        cyclic: false,
        caps: data.drawSettings.addCaps ? 'round' : 'flat',
        fill: false,
        depthOrder: data.drawSettings.depthOrder,
        points,
      };
      // Auto-merge: snap endpoints onto nearby existing endpoints.
      if (data.drawSettings.autoMerge > 0) {
        for (const existing of key.strokes) {
          for (const end of [existing.points[0], existing.points[existing.points.length - 1]]) {
            if (!end) continue;
            const first = stroke.points[0] as GreasePencilPoint;
            const lastPoint = stroke.points[stroke.points.length - 1] as GreasePencilPoint;
            if (dist(first.co, end.co) <= data.drawSettings.autoMerge) first.co = [...end.co];
            if (dist(lastPoint.co, end.co) <= data.drawSettings.autoMerge)
              lastPoint.co = [...end.co];
          }
        }
      }
      key.strokes.push(stroke);
      return done(`Drew ${brush.kind} stroke (${points.length} points)`);
    }
    case 'fill': {
      if (layer.lock) throw new Error('Layer is locked');
      const key = ensureFrame(layer, frame);
      const seed = options.seedPoint ?? options.samples?.[0]?.co;
      if (!seed) throw new Error('Fill needs a seed point');
      const result = fillRegion(key.strokes, seed, options.materialId ?? data.activeMaterialId, {
        ...defaultFillOptions(),
        ...options.fill,
      });
      if (result.stroke) key.strokes.push(result.stroke);
      return done(result.message, { leakage: result.leakage });
    }
    case 'erase': {
      if (layer.lock) throw new Error('Layer is locked');
      const brush = {
        ...defaultGreasePencilBrush(options.brush?.kind ?? 'eraserPoint'),
        ...options.brush,
      };
      const key = ensureFrame(layer, frame);
      for (const sample of options.samples ?? [])
        key.strokes = eraseStrokes(key.strokes, sample.co, brush);
      return done(`Erased with ${brush.kind}`);
    }
    case 'select': {
      const key = frameAt(layer, frame);
      const ids = options.strokeIds ?? [];
      for (const stroke of key.strokes) {
        stroke.select = ids.length === 0 ? true : ids.includes(stroke.id);
        stroke.points.forEach((p) => {
          p.select = stroke.select;
        });
      }
      return done(`Selected ${key.strokes.filter((s) => s.select).length} strokes`);
    }
    case 'transform': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds))
        transformStroke(
          stroke,
          options.translation ?? [0, 0, 0],
          options.scale ?? 1,
          options.rotationZ ?? 0,
        );
      return done('Transformed strokes');
    }
    case 'extrude': {
      const key = ensureFrame(layer, frame);
      const offset = options.translation ?? [0, 0, options.amount ?? 0.5];
      const copies = selectedStrokes(key, options.strokeIds).map((stroke) => {
        const copy = structuredClone(stroke);
        copy.id = nextId('gp-stroke');
        transformStroke(copy, offset, 1, 0);
        return copy;
      });
      key.strokes.push(...copies);
      return done(`Extruded ${copies.length} strokes`);
    }
    case 'subdivide': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds)) {
        const points: GreasePencilPoint[] = [];
        stroke.points.forEach((point, i) => {
          points.push(point);
          const next = stroke.points[i + 1];
          if (next)
            points.push({
              co: lerp3(point.co, next.co, 0.5),
              radius: lerp(point.radius, next.radius, 0.5),
              opacity: lerp(point.opacity, next.opacity, 0.5),
              rotation: lerp(point.rotation, next.rotation, 0.5),
              uv: [lerp(point.uv[0], next.uv[0], 0.5), lerp(point.uv[1], next.uv[1], 0.5)],
              pressure: lerp(point.pressure, next.pressure, 0.5),
            });
        });
        stroke.points = points;
      }
      return done('Subdivided strokes');
    }
    case 'dissolve': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds))
        stroke.points = stroke.points.filter(
          (_, i) => i % 2 === 0 || i === stroke.points.length - 1,
        );
      return done('Dissolved alternate points');
    }
    case 'separate': {
      const key = ensureFrame(layer, frame);
      const moving = selectedStrokes(key, options.strokeIds);
      key.strokes = key.strokes.filter((s) => !moving.includes(s));
      const separated: BlenderObject = {
        id: nextId('grease-pencil'),
        name: `${object.name} separated`,
        kind: 'greasePencil',
        greasePencil: {
          ...structuredClone(data),
          layers: data.layers.map((l) => ({
            ...structuredClone(l),
            frames: [{ frame, type: 'keyframe' as const, strokes: structuredClone(moving) }],
          })),
        },
        transform: structuredClone(object.transform),
        color: object.color,
        visible: true,
      };
      document.objects.push(separated);
      return done(`Separated ${moving.length} strokes`, { createdObjectId: separated.id });
    }
    case 'copy': {
      const key = frameAt(layer, frame);
      data.clipboard = structuredClone(selectedStrokes(key, options.strokeIds));
      return done(`Copied ${data.clipboard.length} strokes`);
    }
    case 'paste': {
      const key = ensureFrame(layer, frame);
      const pasted = structuredClone(data.clipboard ?? []);
      pasted.forEach((stroke) => {
        stroke.id = nextId('gp-stroke');
        transformStroke(stroke, options.translation ?? [0.2, 0.2, 0], 1, 0);
      });
      key.strokes.push(...pasted);
      return done(`Pasted ${pasted.length} strokes`);
    }
    case 'simplify': {
      const key = ensureFrame(layer, frame);
      const tolerance = options.amount ?? 0.05;
      key.strokes = key.strokes.map((stroke) =>
        selectedStrokes(key, options.strokeIds).includes(stroke)
          ? simplifyStroke(stroke, tolerance)
          : stroke,
      );
      return done('Simplified strokes');
    }
    case 'setPoint': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds))
        for (const point of stroke.points) Object.assign(point, options.point ?? {});
      return done('Updated points');
    }
    case 'setStroke': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds))
        Object.assign(stroke, options.stroke ?? {});
      return done('Updated strokes');
    }
    case 'layerAdd': {
      const created: GreasePencilLayer = {
        id: nextId('gp-layer'),
        name: options.name ?? `Layer ${data.layers.length + 1}`,
        hide: false,
        lock: false,
        opacity: 1,
        blendMode: 'regular',
        maskLayerIds: [],
        invertMask: false,
        parentObjectId: null,
        parentBone: '',
        useInViewLayer: true,
        lineChange: false,
        onionSkin: true,
        frames: [{ frame, type: 'keyframe', strokes: [] }],
      };
      data.layers.push(created);
      data.activeLayerId = created.id;
      return done(`Added layer ${created.name}`);
    }
    case 'layerRemove': {
      if (data.layers.length <= 1) throw new Error('Cannot remove the last layer');
      data.layers = data.layers.filter((l) => l.id !== layer.id);
      data.activeLayerId = data.layers[0]?.id ?? '';
      return done(`Removed layer ${layer.name}`);
    }
    case 'layerMove': {
      const index = data.layers.indexOf(layer);
      const target = options.direction === 'down' ? index + 1 : index - 1;
      if (target < 0 || target >= data.layers.length) return done('Layer already at edge');
      const [moved] = data.layers.splice(index, 1);
      if (moved) data.layers.splice(target, 0, moved);
      return done(`Moved layer ${layer.name} ${options.direction ?? 'up'}`);
    }
    case 'layerUpdate': {
      Object.assign(layer, options.layer ?? {});
      if (options.name) layer.name = options.name;
      data.activeLayerId = layer.id;
      return done(`Updated layer ${layer.name}`);
    }
    case 'materialAdd': {
      const material = defaultGreasePencilMaterial(
        options.name ?? `Material ${data.materials.length + 1}`,
      );
      data.materials.push(material);
      data.activeMaterialId = material.id;
      return done(`Added material ${material.name}`);
    }
    case 'materialUpdate': {
      const material = data.materials.find(
        (m) => m.id === (options.materialId ?? data.activeMaterialId),
      );
      if (!material) throw new Error('Material not found');
      if (options.material?.stroke) Object.assign(material.stroke, options.material.stroke);
      if (options.material?.fill) Object.assign(material.fill, options.material.fill);
      const { stroke: _s, fill: _f, ...rest } = options.material ?? {};
      Object.assign(material, rest);
      data.activeMaterialId = material.id;
      return done(`Updated material ${material.name}`);
    }
    case 'materialRemove': {
      if (data.materials.length <= 1) throw new Error('Cannot remove the last material');
      const id = options.materialId ?? data.activeMaterialId;
      data.materials = data.materials.filter((m) => m.id !== id);
      data.activeMaterialId = data.materials[0]?.id ?? '';
      return done('Removed material');
    }
    case 'keyframeInsert': {
      ensureFrame(layer, frame);
      return done(`Inserted keyframe at ${frame}`);
    }
    case 'keyframeBlank': {
      layer.frames = layer.frames.filter((f) => f.frame !== frame);
      layer.frames.push({ frame, type: 'keyframe', strokes: [] });
      layer.frames.sort((a, b) => a.frame - b.frame);
      return done(`Blank keyframe at ${frame}`);
    }
    case 'keyframeDelete': {
      layer.frames = layer.frames.filter((f) => f.frame !== frame);
      if (layer.frames.length === 0) layer.frames.push({ frame: 1, type: 'keyframe', strokes: [] });
      return done(`Deleted keyframe at ${frame}`);
    }
    case 'keyframeDuplicate': {
      const source = frameAt(layer, frame);
      const target = options.targetFrame ?? frame + 10;
      layer.frames = layer.frames.filter((f) => f.frame !== target);
      layer.frames.push({
        frame: target,
        type: source.type,
        strokes: structuredClone(source.strokes),
      });
      layer.frames.sort((a, b) => a.frame - b.frame);
      return done(`Duplicated keyframe ${frame} → ${target}`);
    }
    case 'keyframeBreakdown': {
      const before = [...layer.frames].reverse().find((f) => f.frame < frame);
      const after = layer.frames.find((f) => f.frame > frame);
      if (!before || !after) throw new Error('Breakdown needs keyframes on both sides');
      const t = (frame - before.frame) / (after.frame - before.frame);
      layer.frames = layer.frames.filter((f) => f.frame !== frame);
      layer.frames.push({
        frame,
        type: 'breakdown',
        strokes: interpolateStrokes(before.strokes, after.strokes, t),
      });
      layer.frames.sort((a, b) => a.frame - b.frame);
      return done(`Breakdown keyframe at ${frame}`);
    }
    case 'multiframeTransform': {
      const selected = options.selectedFrames ?? layer.frames.map((f) => f.frame);
      const falloff = clamp(options.falloff ?? 0, 0, 1);
      selected.forEach((keyFrame, i) => {
        const key = layer.frames.find((f) => f.frame === keyFrame);
        if (!key) return;
        const weight =
          1 -
          falloff *
            (selected.length > 1
              ? Math.abs(i - (selected.length - 1) / 2) / ((selected.length - 1) / 2)
              : 0);
        const translation = (options.translation ?? [0, 0, 0]).map((v) => v * weight) as Vec3;
        for (const stroke of key.strokes)
          transformStroke(
            stroke,
            translation,
            1 + ((options.scale ?? 1) - 1) * weight,
            (options.rotationZ ?? 0) * weight,
          );
      });
      return done(`Multiframe transform over ${selected.length} keys`);
    }
    case 'convertToCurve': {
      const key = frameAt(layer, frame);
      const curveObject: BlenderObject = {
        id: nextId('gp-curve'),
        name: `${object.name} curve`,
        kind: 'curve',
        curve: {
          splines: key.strokes.map((stroke) => ({
            id: nextId('spline'),
            type: 'poly' as const,
            cyclic: stroke.cyclic,
            order: 2,
            useEndpoint: true,
            points: stroke.points.map((point) => ({
              id: nextId('curve-point'),
              co: [...point.co] as Vec3,
              handleType: 'vector' as const,
              radius: point.radius,
              tilt: point.rotation,
              weight: 1,
            })),
          })),
          resolutionU: 12,
          bevelDepth: 0.02,
          bevelResolution: 2,
          extrudeDepth: 0,
          fillCaps: true,
          twistMethod: 'minimum',
        },
        transform: structuredClone(object.transform),
        color: object.color,
        visible: true,
      };
      document.objects.push(curveObject);
      return done('Converted strokes to curve', { createdObjectId: curveObject.id });
    }
    case 'convertToMesh': {
      const meshObject: BlenderObject = {
        id: nextId('gp-mesh'),
        name: `${object.name} mesh`,
        kind: 'mesh',
        mesh: greasePencilMesh(data, frame),
        transform: structuredClone(object.transform),
        color: object.color,
        visible: true,
      };
      document.objects.push(meshObject);
      return done('Converted strokes to mesh ribbons', { createdObjectId: meshObject.id });
    }
    case 'convertFromObject': {
      const source = document.objects.find((o) => o.id === options.sourceObjectId);
      if (!source) throw new Error('Source object not found');
      const key = ensureFrame(layer, frame);
      const materialId = data.activeMaterialId;
      if (source.kind === 'curve' && source.curve) {
        for (const spline of source.curve.splines)
          key.strokes.push(
            strokeFromPoints(
              spline.points.map((p) => [...p.co] as Vec3),
              materialId,
              {
                cyclic: spline.cyclic,
              },
            ),
          );
      } else if (source.mesh) {
        const seen = new Set<string>();
        for (const face of source.mesh.faces)
          for (let i = 0; i < face.length; i++) {
            const a = face[i] as number;
            const b = face[(i + 1) % face.length] as number;
            const edgeKey = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(edgeKey)) continue;
            seen.add(edgeKey);
            key.strokes.push(
              strokeFromPoints(
                [
                  [...(source.mesh.vertices[a] as Vec3)] as Vec3,
                  [...(source.mesh.vertices[b] as Vec3)] as Vec3,
                ],
                materialId,
                { radius: 0.02 },
              ),
            );
          }
      } else {
        throw new Error('Source must be a curve or mesh object');
      }
      return done(`Converted ${source.name} to grease pencil strokes`);
    }
    case 'updateSettings': {
      Object.assign(data.drawSettings, options.settings ?? {});
      Object.assign(data.onion, options.onion ?? {});
      return done('Updated draw/onion settings');
    }
    default:
      throw new Error(`Unknown grease pencil operator ${operator}`);
  }
}
