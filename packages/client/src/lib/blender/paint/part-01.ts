/** Part 1 of 2 — split from ../paint.ts; entry re-exports all parts. */
import { meshEdges } from '../mesh-geometry';
import type { BlenderMesh, BlenderPaintData, BlenderPaintPalette, Vec3 } from '../scene-types';
import {
  clampSculptValue,
  cloneSculptMesh,
  defaultSculptBrush,
  resampleStroke,
  type SculptBrush,
  type SculptDab,
  type SculptFalloff,
  sculptFalloffWeight,
  symmetryDabs,
} from '../sculpt';
import { syncMultiresAfterEdit } from '../sculpt-multires';
import {
  type BrushTexture,
  brushTextureWeight,
  defaultBrushTexture,
  normalizeBrushTexture,
} from '../sculpt-texture';

export const clamp = clampSculptValue;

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

export const clampColor = (color: Vec3 | undefined, fallback: Vec3): Vec3 => [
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

export function clonePaintMesh(mesh: BlenderMesh): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  result.paint = paintDataOf(mesh);
  return result;
}

export function neighborLists(mesh: BlenderMesh): number[][] {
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

export function ensureGroup(data: BlenderPaintData, name: string, vertexCount: number) {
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
export function normalizeVertex(data: BlenderPaintData, vertex: number): void {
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
