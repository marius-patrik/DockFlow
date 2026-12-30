import { brushTextureWeight } from '../brush-texture-weight';
import type { BlenderMesh, BlenderPaintData, Vec3 } from '../scene-types';
import {
  defaultSculptBrush,
  resampleStroke,
  type SculptBrush,
  type SculptDab,
  sculptFalloffWeight,
  symmetryDabs,
} from '../sculpt';
import { syncMultiresAfterEdit } from '../sync-multires-after-edit';
import { blendChannel } from './blend-channel';
import { clonePaintMesh } from './clone-paint-mesh';
import { ensureGroup } from './ensure-group';
import { gradientPaletteColor } from './gradient-palette-color';
import { neighborLists } from './neighbor-lists';
import { normalizePaintBrush } from './normalize-paint-brush';
import { normalizeVertex } from './normalize-vertex';
import { clamp, type PaintBrush } from './paint-types';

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
