import { meshEdges } from './mesh-geometry';
import type { BlenderMesh, BlenderPaintData, BlenderPaintPalette, Vec3 } from './scene-types';
import {
  clampSculptValue,
  cloneSculptMesh,
  defaultSculptBrush,
  resampleStroke,
  type SculptBrush,
  type SculptDab,
  type SculptFalloff,
  sculptDataOf,
  sculptFalloffWeight,
  symmetryDabs,
  vertexNormals,
} from './sculpt';
import { syncMultiresAfterEdit } from './sculpt-multires';
import {
  type BrushTexture,
  brushTextureWeight,
  defaultBrushTexture,
  normalizeBrushTexture,
} from './sculpt-texture';

/** Vertex paint + weight paint engine (slice 17, parity §6).
 * Vertex colours are the sculpt colour attribute (sculpt.colors) —
 * one attribute serves sculpt paint and vertex paint, as in
 * Blender. Vertex groups + weights + palettes live in mesh.paint.
 * Strokes reuse the sculpt dab pipeline (spacing resample, falloff
 * curves, mirror/radial/tile symmetry) and run server-side, so the
 * panel and MCP agents paint identically and deterministically.
 * The sculpt mask protects painting too (masked = locked surface). */

const clamp = clampSculptValue;

export type PaintMode = 'vertex' | 'weight';
export type PaintTool = 'draw' | 'blur' | 'smear' | 'fill' | 'gradient';
export type PaintBlendMode =
  'mix' | 'add' | 'subtract' | 'multiply' | 'screen' | 'darken' | 'lighten' | 'difference';

export const PAINT_TOOLS: PaintTool[] = ['draw', 'blur', 'smear', 'fill', 'gradient'];
export const PAINT_BLEND_MODES: PaintBlendMode[] = [
  'mix',
  'add',
  'subtract',
  'multiply',
  'screen',
  'darken',
  'lighten',
  'difference',
];

export interface PaintBrush {
  mode: PaintMode;
  tool: PaintTool;
  radius: number;
  /** 0..1 per-dab application strength. */
  strength: number;
  falloff: SculptFalloff;
  falloffCurve?: number[] | undefined;
  spacing: number;
  symmetry: [boolean, boolean, boolean];
  radialCount?: number | undefined;
  radialAxis?: 0 | 1 | 2 | undefined;
  tileOffsets?: Vec3 | undefined;
  /** Vertex paint colour (linear RGB 0..1). */
  color: Vec3;
  /** Gradient end colour / weight. */
  color2: Vec3;
  blend: PaintBlendMode;
  /** Weight paint target value 0..1 (draw/fill), gradient start. */
  weight: number;
  weight2: number;
  /** Vertex group painted in weight mode; created when missing. */
  group: string;
  /** Weight paint: renormalise all unlocked groups per painted
   * vertex so weights sum to 1 (Blender auto-normalize). */
  autoNormalize: boolean;
  /** Gradient direction axis (object-local). */
  gradientAxis: 0 | 1 | 2;
  /** Texture mask multiplying paint weight (slice 19). */
  texture?: BrushTexture | undefined;
}

export function defaultPaintBrush(): PaintBrush {
  return {
    mode: 'vertex',
    tool: 'draw',
    radius: 0.5,
    strength: 0.8,
    falloff: 'smooth',
    spacing: 0.1,
    symmetry: [false, false, false],
    radialCount: 1,
    radialAxis: 1,
    tileOffsets: [0, 0, 0],
    color: [0.8, 0.2, 0.2],
    color2: [0.2, 0.3, 0.9],
    blend: 'mix',
    weight: 1,
    weight2: 0,
    group: 'Group',
    autoNormalize: false,
    gradientAxis: 1,
    texture: defaultBrushTexture(),
  };
}

const clampColor = (color: Vec3 | undefined, fallback: Vec3): Vec3 => [
  clamp(color?.[0] ?? fallback[0], 0, 1),
  clamp(color?.[1] ?? fallback[1], 0, 1),
  clamp(color?.[2] ?? fallback[2], 0, 1),
];

export function normalizePaintBrush(brush: PaintBrush): PaintBrush {
  const base = defaultPaintBrush();
  return {
    mode: brush.mode === 'weight' ? 'weight' : 'vertex',
    tool: PAINT_TOOLS.includes(brush.tool) ? brush.tool : base.tool,
    radius: clamp(brush.radius, 0.001, 100),
    strength: clamp(brush.strength, 0, 1),
    falloff: ['smooth', 'sharp', 'root', 'linear', 'constant', 'custom'].includes(brush.falloff)
      ? brush.falloff
      : base.falloff,
    falloffCurve: brush.falloffCurve?.slice(0, 32).map((v) => clamp(v, 0, 1)),
    spacing: clamp(brush.spacing, 0.01, 2),
    symmetry: [
      brush.symmetry?.[0] === true,
      brush.symmetry?.[1] === true,
      brush.symmetry?.[2] === true,
    ],
    radialCount: Math.max(1, Math.min(64, Math.round(brush.radialCount ?? 1))),
    radialAxis: brush.radialAxis === 0 || brush.radialAxis === 2 ? brush.radialAxis : 1,
    tileOffsets: [0, 1, 2].map((axis) =>
      clamp(Math.abs(brush.tileOffsets?.[axis] ?? 0), 0, 1000),
    ) as Vec3,
    color: clampColor(brush.color, base.color),
    color2: clampColor(brush.color2, base.color2),
    blend: PAINT_BLEND_MODES.includes(brush.blend) ? brush.blend : 'mix',
    weight: clamp(brush.weight, 0, 1),
    weight2: clamp(brush.weight2, 0, 1),
    group: (brush.group || base.group).slice(0, 100),
    autoNormalize: brush.autoNormalize === true,
    gradientAxis: brush.gradientAxis === 0 || brush.gradientAxis === 2 ? brush.gradientAxis : 1,
    texture: normalizeBrushTexture(brush.texture),
  };
}

/** Paint data aligned to the mesh, repairing any length drift and
 * dropping duplicate group names (first wins). */
export function paintDataOf(mesh: BlenderMesh): BlenderPaintData {
  const seen = new Set<string>();
  const vertexGroups = (mesh.paint?.vertexGroups ?? [])
    .filter((group) => {
      if (!group.name || seen.has(group.name)) return false;
      seen.add(group.name);
      return true;
    })
    .slice(0, 256)
    .map((group) => ({
      name: group.name.slice(0, 100),
      weights: mesh.vertices.map((_, i) => clamp(group.weights[i] ?? 0, 0, 1)),
      ...(group.locked ? { locked: true } : {}),
    }));
  const activeGroup = vertexGroups.some((g) => g.name === mesh.paint?.activeGroup)
    ? mesh.paint?.activeGroup
    : vertexGroups[0]?.name;
  return {
    vertexGroups,
    ...(activeGroup ? { activeGroup } : {}),
    palettes: (mesh.paint?.palettes ?? []).slice(0, 64).map((palette) => ({
      name: (palette.name || 'Palette').slice(0, 100),
      colors: palette.colors.slice(0, 256).map((c) => clampColor(c, [1, 1, 1])),
    })),
  };
}

function clonePaintMesh(mesh: BlenderMesh): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  result.paint = paintDataOf(mesh);
  return result;
}

function neighborLists(mesh: BlenderMesh): number[][] {
  const lists = mesh.vertices.map(() => new Set<number>());
  for (const [a, b] of meshEdges(mesh)) {
    lists[a]?.add(b);
    lists[b]?.add(a);
  }
  return lists.map((set) => [...set]);
}

/** Blend one channel: result of applying `source` over `base` with
 * the blend mode, mixed by alpha. Weight paint uses the same maths
 * on its single channel. */
export function blendChannel(
  base: number,
  source: number,
  mode: PaintBlendMode,
  alpha: number,
): number {
  let blended: number;
  switch (mode) {
    case 'add':
      blended = base + source;
      break;
    case 'subtract':
      blended = base - source;
      break;
    case 'multiply':
      blended = base * source;
      break;
    case 'screen':
      blended = 1 - (1 - base) * (1 - source);
      break;
    case 'darken':
      blended = Math.min(base, source);
      break;
    case 'lighten':
      blended = Math.max(base, source);
      break;
    case 'difference':
      blended = Math.abs(base - source);
      break;
    default:
      blended = source;
  }
  return clamp(base + (clamp(blended, 0, 1) - base) * clamp(alpha, 0, 1), 0, 1);
}

/** Blender weight-paint colour ramp: blue (0) → cyan → green →
 * yellow → red (1). */
export function weightToColor(weight: number): Vec3 {
  const w = clamp(weight, 0, 1);
  const stops: Array<[number, Vec3]> = [
    [0, [0, 0, 1]],
    [0.25, [0, 1, 1]],
    [0.5, [0, 1, 0]],
    [0.75, [1, 1, 0]],
    [1, [1, 0, 0]],
  ];
  for (let i = 1; i < stops.length; i++) {
    const [hi, hiColor] = stops[i] as [number, Vec3];
    if (w <= hi) {
      const [lo, loColor] = stops[i - 1] as [number, Vec3];
      const t = hi === lo ? 0 : (w - lo) / (hi - lo);
      return [0, 1, 2].map(
        (axis) =>
          (loColor[axis] as number) + ((hiColor[axis] as number) - (loColor[axis] as number)) * t,
      ) as Vec3;
    }
  }
  return [1, 0, 0];
}

export const DEFAULT_PALETTE: BlenderPaintPalette = {
  name: 'Default',
  colors: [
    [0.8, 0.1, 0.1],
    [0.9, 0.45, 0.1],
    [0.95, 0.8, 0.15],
    [0.25, 0.7, 0.25],
    [0.15, 0.55, 0.85],
    [0.35, 0.25, 0.8],
    [0.85, 0.4, 0.7],
    [0.95, 0.95, 0.95],
    [0.5, 0.5, 0.5],
    [0.1, 0.1, 0.1],
  ],
};

/** Gradient palette sample: stops evenly spaced, linear between. */
export function gradientPaletteColor(stops: Vec3[], t: number): Vec3 {
  if (stops.length === 0) return [1, 1, 1];
  if (stops.length === 1) return [...(stops[0] as Vec3)] as Vec3;
  const pos = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const f = pos - i;
  const a = stops[i] as Vec3;
  const b = stops[i + 1] as Vec3;
  return [0, 1, 2].map(
    (axis) => (a[axis] as number) + ((b[axis] as number) - (a[axis] as number)) * f,
  ) as Vec3;
}

function ensureGroup(data: BlenderPaintData, name: string, vertexCount: number) {
  let group = data.vertexGroups.find((g) => g.name === name);
  if (!group) {
    group = { name, weights: Array.from({ length: vertexCount }, () => 0) };
    data.vertexGroups.push(group);
  }
  data.activeGroup = group.name;
  return group;
}

/** Renormalise one vertex across unlocked groups (auto-normalize +
 * normalize-all share this). Locked groups keep their weight and
 * the remainder is distributed over the unlocked ones. */
function normalizeVertex(data: BlenderPaintData, vertex: number): void {
  const lockedSum = data.vertexGroups
    .filter((g) => g.locked)
    .reduce((sum, g) => sum + (g.weights[vertex] as number), 0);
  const unlocked = data.vertexGroups.filter((g) => !g.locked);
  const unlockedSum = unlocked.reduce((sum, g) => sum + (g.weights[vertex] as number), 0);
  const target = Math.max(0, 1 - lockedSum);
  if (unlockedSum <= 1e-9) return;
  for (const group of unlocked) {
    group.weights[vertex] = clamp(((group.weights[vertex] as number) / unlockedSum) * target, 0, 1);
  }
}

/** Apply one paint stroke. Returns a new mesh; input is untouched.
 * Draw/fill/gradient apply the brush colour or weight through the
 * blend mode; blur mixes toward the neighbour average; smear drags
 * colour/weight along the dab delta (sampled from the nearest
 * vertex behind the stroke). Fill ignores falloff inside the
 * radius. Gradient maps the mesh bounds along gradientAxis. */
export function applyPaintStroke(
  mesh: BlenderMesh,
  brushInput: PaintBrush,
  points: SculptDab[],
): BlenderMesh {
  const brush = normalizePaintBrush(brushInput);
  const result = clonePaintMesh(mesh);
  const sculpt = result.sculpt as NonNullable<BlenderMesh['sculpt']>;
  const data = result.paint as BlenderPaintData;
  if (points.length === 0 || result.vertices.length === 0) return result;
  const group =
    brush.mode === 'weight' ? ensureGroup(data, brush.group, result.vertices.length) : null;
  if (group?.locked) return result;
  // Reuse the sculpt dab pipeline for resampling + symmetry.
  const sculptBrush: SculptBrush = {
    ...defaultSculptBrush(),
    radius: brush.radius,
    falloff: brush.falloff,
    falloffCurve: brush.falloffCurve,
    spacing: brush.spacing,
    symmetry: brush.symmetry,
    radialCount: brush.radialCount,
    radialAxis: brush.radialAxis,
    tileOffsets: brush.tileOffsets,
  };
  const dabs = resampleStroke(
    points.map((p) => ({ ...p, pressure: clamp(p.pressure, 0, 1) })),
    brush.spacing * brush.radius,
  ).flatMap((dab) => symmetryDabs(dab, sculptBrush));
  const neighbors = neighborLists(result);
  const axis = brush.gradientAxis;
  const axisValues = result.vertices.map((v) => v[axis] as number);
  const axisMin = Math.min(...axisValues);
  const axisSpan = Math.max(...axisValues) - axisMin || 1;
  const painted = new Set<number>();

  for (const dab of dabs) {
    // Snapshot so blur/smear read pre-dab values, not half-painted.
    const colorsBefore = sculpt.colors.map((c) => [...c] as Vec3);
    const weightsBefore = group ? [...group.weights] : [];
    for (let i = 0; i < result.vertices.length; i++) {
      const vertex = result.vertices[i] as Vec3;
      const distance = Math.hypot(
        vertex[0] - dab.co[0],
        vertex[1] - dab.co[1],
        vertex[2] - dab.co[2],
      );
      if (distance > brush.radius) continue;
      const free = 1 - (sculpt.mask[i] as number);
      if (free <= 0) continue;
      const falloff =
        brush.tool === 'fill' ? 1 : sculptFalloffWeight(sculptBrush, distance / brush.radius);
      const alpha =
        clamp(brush.strength * falloff * dab.pressure, 0, 1) *
        free *
        brushTextureWeight(brush.texture, vertex, dab.co, dab.normal, brush.radius);
      if (alpha <= 0) continue;
      painted.add(i);

      let sourceColor = brush.color;
      let sourceWeight = brush.weight;
      if (brush.tool === 'gradient') {
        const t = ((vertex[axis] as number) - axisMin) / axisSpan;
        sourceColor = gradientPaletteColor([brush.color, brush.color2], t);
        sourceWeight = brush.weight + (brush.weight2 - brush.weight) * t;
      } else if (brush.tool === 'blur') {
        const around = neighbors[i] ?? [];
        if (around.length === 0) continue;
        const average: Vec3 = [0, 0, 0];
        let weightSum = 0;
        for (const n of around) {
          const c = colorsBefore[n] as Vec3;
          average[0] += c[0] / around.length;
          average[1] += c[1] / around.length;
          average[2] += c[2] / around.length;
          weightSum += (weightsBefore[n] ?? 0) / around.length;
        }
        sourceColor = average;
        sourceWeight = weightSum;
      } else if (brush.tool === 'smear') {
        const delta = dab.delta ?? [0, 0, 0];
        if (Math.hypot(delta[0], delta[1], delta[2]) < 1e-9) continue;
        // Colour comes from where the brush just was: nearest vertex
        // to this vertex shifted back along the drag delta.
        const from: Vec3 = [vertex[0] - delta[0], vertex[1] - delta[1], vertex[2] - delta[2]];
        let nearest = i;
        let nearestDistance = Number.POSITIVE_INFINITY;
        result.vertices.forEach((candidate, index) => {
          const d = Math.hypot(
            candidate[0] - from[0],
            candidate[1] - from[1],
            candidate[2] - from[2],
          );
          if (d < nearestDistance) {
            nearestDistance = d;
            nearest = index;
          }
        });
        sourceColor = colorsBefore[nearest] as Vec3;
        sourceWeight = weightsBefore[nearest] ?? 0;
      }

      if (brush.mode === 'vertex') {
        const current = sculpt.colors[i] as Vec3;
        const blend = brush.tool === 'blur' || brush.tool === 'smear' ? 'mix' : brush.blend;
        sculpt.colors[i] = [0, 1, 2].map((channel) =>
          blendChannel(current[channel] as number, sourceColor[channel] as number, blend, alpha),
        ) as Vec3;
      } else if (group) {
        const blend = brush.tool === 'blur' || brush.tool === 'smear' ? 'mix' : brush.blend;
        group.weights[i] = blendChannel(group.weights[i] as number, sourceWeight, blend, alpha);
      }
    }
  }
  if (brush.mode === 'weight' && brush.autoNormalize) {
    for (const vertex of painted) normalizeVertex(data, vertex);
  }
  return syncMultiresAfterEdit(result);
}

export type PaintOperator =
  | 'dirtyVertexColors'
  | 'vertexColorFromMaterial'
  | 'clearVertexColors'
  | 'invertVertexColors'
  | 'smoothVertexColors'
  | 'normalizeAllWeights'
  | 'normalizeGroupWeights'
  | 'invertWeights'
  | 'cleanWeights'
  | 'limitTotalWeights'
  | 'smoothWeights'
  | 'mirrorWeights'
  | 'assignWeight'
  | 'removeWeight';

export const PAINT_OPERATORS: PaintOperator[] = [
  'dirtyVertexColors',
  'vertexColorFromMaterial',
  'clearVertexColors',
  'invertVertexColors',
  'smoothVertexColors',
  'normalizeAllWeights',
  'normalizeGroupWeights',
  'invertWeights',
  'cleanWeights',
  'limitTotalWeights',
  'smoothWeights',
  'mirrorWeights',
  'assignWeight',
  'removeWeight',
];

export interface PaintOperatorOptions {
  group?: string | undefined;
  /** Material base colour for vertexColorFromMaterial (linear RGB). */
  color?: Vec3 | undefined;
  /** dirtyVertexColors blur iterations / smooth iterations. */
  iterations?: number | undefined;
  /** cleanWeights threshold, limitTotalWeights max groups. */
  threshold?: number | undefined;
  limit?: number | undefined;
  /** assignWeight value. */
  weight?: number | undefined;
}

/** Whole-mesh paint operators (Blender Paint/Weights menus). */
export function applyPaintOperator(
  mesh: BlenderMesh,
  operator: PaintOperator,
  options: PaintOperatorOptions = {},
): BlenderMesh {
  const result = clonePaintMesh(mesh);
  const sculpt = result.sculpt as NonNullable<BlenderMesh['sculpt']>;
  const data = result.paint as BlenderPaintData;
  const neighbors = neighborLists(result);
  const iterations = Math.max(1, Math.min(50, Math.round(options.iterations ?? 1)));
  const groupName = options.group ?? data.activeGroup ?? 'Group';
  const group = data.vertexGroups.find((g) => g.name === groupName);

  const smoothColors = (rounds: number) => {
    for (let round = 0; round < rounds; round++) {
      const before = sculpt.colors.map((c) => [...c] as Vec3);
      sculpt.colors = before.map((color, i) => {
        const around = neighbors[i] ?? [];
        if (around.length === 0) return color;
        const average: Vec3 = [0, 0, 0];
        for (const n of around) {
          const c = before[n] as Vec3;
          average[0] += c[0] / around.length;
          average[1] += c[1] / around.length;
          average[2] += c[2] / around.length;
        }
        return [0, 1, 2].map(
          (axis) =>
            (color[axis] as number) + ((average[axis] as number) - (color[axis] as number)) * 0.5,
        ) as Vec3;
      });
    }
  };

  switch (operator) {
    case 'dirtyVertexColors': {
      // Cavity dirt: vertices below their neighbour average darken,
      // ridges stay clean — Blender's Dirty Vertex Colors (AO-ish).
      const before = sculpt.colors.map((c) => [...c] as Vec3);
      const normals = vertexNormals(result);
      sculpt.colors = before.map((color, i) => {
        const around = neighbors[i] ?? [];
        if (around.length === 0) return color;
        const vertex = result.vertices[i] as Vec3;
        const average: Vec3 = [0, 0, 0];
        for (const n of around) {
          const v = result.vertices[n] as Vec3;
          average[0] += v[0] / around.length;
          average[1] += v[1] / around.length;
          average[2] += v[2] / around.length;
        }
        // Signed cavity depth along the vertex normal: neighbours
        // sitting above the vertex mean it is in a hollow.
        const normal = normals[i] as Vec3;
        const depth = Math.max(
          0,
          (average[0] - vertex[0]) * normal[0] +
            (average[1] - vertex[1]) * normal[1] +
            (average[2] - vertex[2]) * normal[2],
        );
        const shade = clamp(1 - depth * 4, 0.25, 1);
        return [color[0] * shade, color[1] * shade, color[2] * shade] as Vec3;
      });
      smoothColors(iterations);
      break;
    }
    case 'vertexColorFromMaterial': {
      const color = clampColor(options.color, [1, 1, 1]);
      sculpt.colors = sculpt.colors.map(() => [...color] as Vec3);
      break;
    }
    case 'clearVertexColors':
      sculpt.colors = sculpt.colors.map(() => [1, 1, 1] as Vec3);
      break;
    case 'invertVertexColors':
      sculpt.colors = sculpt.colors.map((c) => [1 - c[0], 1 - c[1], 1 - c[2]] as Vec3);
      break;
    case 'smoothVertexColors':
      smoothColors(iterations);
      break;
    case 'normalizeAllWeights':
      for (let i = 0; i < result.vertices.length; i++) normalizeVertex(data, i);
      break;
    case 'normalizeGroupWeights': {
      if (!group || group.locked) break;
      const max = Math.max(...group.weights, 0);
      if (max > 1e-9) group.weights = group.weights.map((w) => clamp(w / max, 0, 1));
      break;
    }
    case 'invertWeights':
      if (group && !group.locked) group.weights = group.weights.map((w) => 1 - w);
      break;
    case 'cleanWeights': {
      const threshold = clamp(options.threshold ?? 0.01, 0, 1);
      for (const g of data.vertexGroups) {
        if (g.locked) continue;
        g.weights = g.weights.map((w) => (w < threshold ? 0 : w));
      }
      break;
    }
    case 'limitTotalWeights': {
      const limit = Math.max(1, Math.min(32, Math.round(options.limit ?? 4)));
      for (let i = 0; i < result.vertices.length; i++) {
        const ranked = data.vertexGroups
          .map((g) => ({ group: g, weight: g.weights[i] as number }))
          .sort((a, b) => b.weight - a.weight);
        ranked.forEach((entry, rank) => {
          if (rank >= limit && !entry.group.locked) entry.group.weights[i] = 0;
        });
      }
      break;
    }
    case 'smoothWeights': {
      if (!group || group.locked) break;
      for (let round = 0; round < iterations; round++) {
        const before = [...group.weights];
        group.weights = before.map((weight, i) => {
          const around = neighbors[i] ?? [];
          if (around.length === 0) return weight;
          const average = around.reduce((sum, n) => sum + (before[n] as number), 0) / around.length;
          return clamp(weight + (average - weight) * 0.5, 0, 1);
        });
      }
      break;
    }
    case 'mirrorWeights': {
      // Mirror active-group weights across local X (nearest vertex
      // to the mirrored position), creating the .L/.R counterpart
      // group when the name carries a side suffix.
      if (!group) break;
      const counterpartName = /\.L$/i.test(group.name)
        ? group.name.replace(/\.L$/i, '.R')
        : /\.R$/i.test(group.name)
          ? group.name.replace(/\.R$/i, '.L')
          : group.name;
      const target =
        counterpartName === group.name
          ? group
          : ensureGroup(data, counterpartName, result.vertices.length);
      if (target.locked) break;
      const source = [...group.weights];
      target.weights = result.vertices.map((vertex) => {
        let nearest = 0;
        let nearestDistance = Number.POSITIVE_INFINITY;
        result.vertices.forEach((candidate, index) => {
          const d = Math.hypot(
            candidate[0] + vertex[0],
            candidate[1] - vertex[1],
            candidate[2] - vertex[2],
          );
          if (d < nearestDistance) {
            nearestDistance = d;
            nearest = index;
          }
        });
        return source[nearest] as number;
      });
      break;
    }
    case 'assignWeight': {
      const target = ensureGroup(data, groupName, result.vertices.length);
      if (!target.locked) {
        target.weights = target.weights.map(() => clamp(options.weight ?? 1, 0, 1));
      }
      break;
    }
    case 'removeWeight':
      if (group && !group.locked) group.weights = group.weights.map(() => 0);
      break;
  }
  return syncMultiresAfterEdit(result);
}

export type VertexGroupOperator =
  'add' | 'remove' | 'rename' | 'duplicate' | 'setActive' | 'lock' | 'unlock';

export const VERTEX_GROUP_OPERATORS: VertexGroupOperator[] = [
  'add',
  'remove',
  'rename',
  'duplicate',
  'setActive',
  'lock',
  'unlock',
];

/** Vertex-group lifecycle. Names stay unique with Blender-style
 * .001 suffixing on add/duplicate collisions. */
export function applyVertexGroupOperator(
  mesh: BlenderMesh,
  operator: VertexGroupOperator,
  options: { name?: string | undefined; newName?: string | undefined } = {},
): BlenderMesh {
  const result = clonePaintMesh(mesh);
  const data = result.paint as BlenderPaintData;
  const uniqueName = (base: string) => {
    const trimmed = (base || 'Group').slice(0, 100);
    if (!data.vertexGroups.some((g) => g.name === trimmed)) return trimmed;
    for (let suffix = 1; suffix < 1000; suffix++) {
      const candidate = `${trimmed}.${String(suffix).padStart(3, '0')}`;
      if (!data.vertexGroups.some((g) => g.name === candidate)) return candidate;
    }
    return trimmed;
  };
  const name = options.name ?? data.activeGroup;
  const group = data.vertexGroups.find((g) => g.name === name);
  switch (operator) {
    case 'add': {
      const created = {
        name: uniqueName(options.name ?? 'Group'),
        weights: result.vertices.map(() => 0),
      };
      data.vertexGroups.push(created);
      data.activeGroup = created.name;
      break;
    }
    case 'remove':
      if (group) {
        data.vertexGroups = data.vertexGroups.filter((g) => g !== group);
        if (data.activeGroup === group.name) data.activeGroup = data.vertexGroups[0]?.name;
      }
      break;
    case 'rename':
      if (group && options.newName) {
        const renamed = uniqueName(options.newName);
        if (data.activeGroup === group.name) data.activeGroup = renamed;
        group.name = renamed;
      }
      break;
    case 'duplicate':
      if (group) {
        const copy = {
          name: uniqueName(`${group.name} copy`),
          weights: [...group.weights],
          ...(group.locked ? { locked: true } : {}),
        };
        data.vertexGroups.push(copy);
        data.activeGroup = copy.name;
      }
      break;
    case 'setActive':
      if (group) data.activeGroup = group.name;
      break;
    case 'lock':
      if (group) group.locked = true;
      break;
    case 'unlock':
      if (group) delete group.locked;
      break;
  }
  return result;
}

export interface PaintSample {
  vertex: number;
  color: Vec3;
  weights: Array<{ group: string; weight: number }>;
}

/** Sample colour + weights at the nearest vertex (eyedropper). */
export function samplePaint(mesh: BlenderMesh, point: Vec3): PaintSample {
  const sculpt = sculptDataOf(mesh);
  const data = paintDataOf(mesh);
  let nearest = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  mesh.vertices.forEach((vertex, index) => {
    const d = Math.hypot(vertex[0] - point[0], vertex[1] - point[1], vertex[2] - point[2]);
    if (d < nearestDistance) {
      nearestDistance = d;
      nearest = index;
    }
  });
  return {
    vertex: nearest,
    color: sculpt.colors[nearest] ?? [1, 1, 1],
    weights: data.vertexGroups.map((g) => ({
      group: g.name,
      weight: g.weights[nearest] ?? 0,
    })),
  };
}

export interface PaintStatistics {
  vertexCount: number;
  paintedVertices: number;
  groupCount: number;
  activeGroup: string | null;
  groups: Array<{
    name: string;
    locked: boolean;
    weightedVertices: number;
    maxWeight: number;
    meanWeight: number;
  }>;
  paletteCount: number;
}

export function paintStatistics(mesh: BlenderMesh): PaintStatistics {
  const sculpt = sculptDataOf(mesh);
  const data = paintDataOf(mesh);
  return {
    vertexCount: mesh.vertices.length,
    paintedVertices: sculpt.colors.filter((c) => c[0] < 0.99 || c[1] < 0.99 || c[2] < 0.99).length,
    groupCount: data.vertexGroups.length,
    activeGroup: data.activeGroup ?? null,
    groups: data.vertexGroups.map((group) => ({
      name: group.name,
      locked: group.locked === true,
      weightedVertices: group.weights.filter((w) => w > 0.001).length,
      maxWeight: Math.max(...group.weights, 0),
      meanWeight: group.weights.length
        ? group.weights.reduce((sum, w) => sum + w, 0) / group.weights.length
        : 0,
    })),
    paletteCount: data.palettes.length,
  };
}
