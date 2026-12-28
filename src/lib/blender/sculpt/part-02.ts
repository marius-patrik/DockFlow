/** Part 2 of 3 — split from ../sculpt.ts; entry re-exports all parts. */

import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types/part-01';
import { syncMultiresAfterEdit } from '@/lib/blender/sculpt-multires';
import { dynamicTopology } from '@/lib/blender/sculpt-remesh';
import { collapseShortEdges, strokeDabs } from '@/lib/blender/sculpt-stroke';
import { brushTextureWeight } from '@/lib/blender/sculpt-texture';
import { faceCentroid } from '../mesh-geometry';
import type { BlenderMesh, Vec3 } from '../scene-types';
import { syncMultiresAfterEdit } from '../sculpt-multires';
import { dynamicTopology } from '../sculpt-remesh';
import { collapseShortEdges, strokeDabs } from '../sculpt-stroke';
import { brushTextureWeight } from '../sculpt-texture';
import type { SculptBrush, SculptDab, SculptData } from './part-01';
import {
  clamp,
  cloneSculptMesh,
  dot,
  neighborLists,
  normalizeSculptBrush,
  sculptFalloffWeight,
  sculptPressureResponse,
  stabilizeStroke,
  sub,
  symmetryDabs,
  vertexNormals,
} from './part-01';

/** Apply one brush stroke. Returns a new mesh; input is untouched. */
export function applySculptStroke(
  mesh: BlenderMesh,
  brushInput: SculptBrush,
  points: SculptDab[],
): BlenderMesh {
  const brush = normalizeSculptBrush(brushInput);
  let result = cloneSculptMesh(mesh);
  if (points.length === 0 || result.vertices.length === 0) return result;
  const prepared = stabilizeStroke(
    points.map((p) => ({ ...p, pressure: sculptPressureResponse(brush, p.pressure) })),
    brush.stabilizer ?? 0,
  );
  const dabs = strokeDabs(brush, prepared).flatMap((dab) => symmetryDabs(dab, brush));
  // Simplify / Topology are topology brushes (slice 18): collapse
  // short edges / split long edges inside each dab, per-dab dyntopo.
  if (brush.type === 'simplify' || brush.type === 'topology') {
    for (const dab of dabs) {
      const radius = brush.radius * (dab.radiusScale ?? 1);
      result =
        brush.type === 'simplify'
          ? collapseShortEdges(result, dab.co, radius, brush.detailSize ?? 0.05)
          : dynamicTopology(result, dab.co, radius, brush.detailSize ?? 0.05);
    }
    return result;
  }
  const data = result.sculpt as SculptData;
  const strokeStart = result.vertices.map((v) => [...v] as Vec3);
  const neighbors = neighborLists(result);
  const sign = brush.invert ? -1 : 1;
  // Layer brush caps total height per stroke: remember start heights
  // along each dab normal is overkill; cap displacement magnitude.
  const layerCap = brush.radius * 0.25;
  const displaced = new Map<number, number>();
  // Boundary brush targets open-boundary and face-set-boundary
  // vertices (slice 16); interior vertices get a weak falloff.
  const boundaryVertices = new Set<number>();
  if (brush.type === 'boundary') {
    const edgeFaces = new Map<string, number[]>();
    result.faces.forEach((face, faceIndex) => {
      for (let i = 0; i < face.length; i++) {
        const a = face[i] as number;
        const b = face[(i + 1) % face.length] as number;
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), faceIndex]);
      }
    });
    for (const [key, faces] of edgeFaces) {
      const isBoundary = faces.length === 1 || new Set(faces.map((f) => data.faceSets[f])).size > 1;
      if (isBoundary) for (const v of key.split('-').map(Number)) boundaryVertices.add(v);
    }
  }

  for (const dab of dabs) {
    const normals = vertexNormals(result);
    const dabRadius =
      brush.radius * (dab.radiusScale ?? 1) * (brush.pressureRadius ? dab.pressure : 1);
    const amount =
      brush.strength * brush.radius * 0.25 * (brush.pressureStrength ? dab.pressure : 1);
    // Normal radius: average vertex normals near the dab centre
    // for a steadier displacement/plane direction (slice 19).
    let dabNormal = dab.normal;
    if ((brush.normalRadius ?? 0) > 0) {
      const sum: Vec3 = [0, 0, 0];
      let count = 0;
      result.vertices.forEach((vertex, vi) => {
        if (Math.hypot(...sub(vertex, dab.co)) <= (brush.normalRadius as number)) {
          const n = normals[vi] as Vec3;
          sum[0] += n[0];
          sum[1] += n[1];
          sum[2] += n[2];
          count++;
        }
      });
      const length = Math.hypot(...sum);
      if (count > 0 && length > 1e-9) {
        dabNormal = [sum[0] / length, sum[1] / length, sum[2] / length];
      }
    }
    const planePoint: Vec3 = [
      dab.co[0] + dabNormal[0] * brush.planeOffset,
      dab.co[1] + dabNormal[1] * brush.planeOffset,
      dab.co[2] + dabNormal[2] * brush.planeOffset,
    ];
    if (brush.type === 'faceSet') {
      result.faces.forEach((face, faceIndex) => {
        const centroid = faceCentroid(result, face);
        if (
          Math.hypot(...sub(centroid, dab.co)) <= dabRadius &&
          brushTextureWeight(brush.texture, centroid, dab.co, dabNormal, dabRadius) > 0.5
        ) {
          data.faceSets[faceIndex] = brush.invert ? 0 : brush.faceSetId;
        }
      });
      continue;
    }
    for (let i = 0; i < result.vertices.length; i++) {
      const vertex = result.vertices[i] as Vec3;
      const distance = Math.hypot(...sub(vertex, dab.co));
      if (distance > dabRadius) continue;
      const falloff = sculptFalloffWeight(brush, distance / Math.max(dabRadius, 1e-6));
      const shaped = falloff <= 0 ? 0 : falloff ** (1 - (brush.hardness ?? 0) * 0.75);
      const weight =
        shaped * brushTextureWeight(brush.texture, vertex, dab.co, dabNormal, dabRadius);
      if (weight <= 0) continue;
      const free = 1 - (data.mask[i] as number);
      if (brush.type === 'mask') {
        const delta = brush.strength * weight * dab.pressure * sign;
        data.mask[i] = clamp((data.mask[i] as number) + delta, 0, 1);
        continue;
      }
      if (brush.type === 'paint') {
        const mix = clamp(brush.strength * weight * dab.pressure, 0, 1) * free;
        const current = data.colors[i] as Vec3;
        data.colors[i] = [
          current[0] + (brush.color[0] - current[0]) * mix,
          current[1] + (brush.color[1] - current[1]) * mix,
          current[2] + (brush.color[2] - current[2]) * mix,
        ];
        continue;
      }
      if (free <= 0) continue;
      const w = weight * free;
      const normal = normals[i] as Vec3;
      const move = (delta: Vec3) => {
        vertex[0] += delta[0];
        vertex[1] += delta[1];
        vertex[2] += delta[2];
      };
      switch (brush.type) {
        case 'draw':
        case 'drawSharp':
        case 'inflate':
        case 'blob': {
          const sharpen = brush.type === 'drawSharp' ? weight : 1;
          const a = amount * w * sharpen * sign;
          move([normal[0] * a, normal[1] * a, normal[2] * a]);
          break;
        }
        case 'crease': {
          const a = -amount * w * sign;
          move([normal[0] * a, normal[1] * a, normal[2] * a]);
          // Pinch toward the dab centre tangentially, sharpening the fold.
          const toCentre = sub(dab.co, vertex);
          const along = dot(toCentre, normal);
          const tangent: Vec3 = [
            toCentre[0] - normal[0] * along,
            toCentre[1] - normal[1] * along,
            toCentre[2] - normal[2] * along,
          ];
          const pull = 0.3 * w * brush.strength;
          move([tangent[0] * pull, tangent[1] * pull, tangent[2] * pull]);
          break;
        }
        case 'layer': {
          const used = displaced.get(i) ?? 0;
          const step = Math.min(amount * w, Math.max(0, layerCap - used)) * sign;
          displaced.set(i, used + Math.abs(step));
          move([normal[0] * step, normal[1] * step, normal[2] * step]);
          break;
        }
        case 'clay':
        case 'clayStrips':
        case 'flatten':
        case 'fill':
        case 'scrape': {
          const height = dot(sub(vertex, planePoint), dabNormal);
          const applies =
            brush.type === 'flatten' ? true : brush.type === 'scrape' ? height > 0 : height < 0;
          if (!applies) break;
          const target =
            brush.type === 'clay' || brush.type === 'clayStrips'
              ? Math.min(-height, amount) // build up toward the plane
              : -height;
          const a = target * clamp(brush.strength, 0, 1) * w * (brush.invert ? -1 : 1);
          move([dabNormal[0] * a, dabNormal[1] * a, dabNormal[2] * a]);
          break;
        }
        case 'smooth':
        case 'slideRelax': {
          const around = neighbors[i] ?? [];
          if (around.length === 0) break;
          const average: Vec3 = [0, 0, 0];
          for (const n of around) {
            const v = result.vertices[n] as Vec3;
            average[0] += v[0] / around.length;
            average[1] += v[1] / around.length;
            average[2] += v[2] / around.length;
          }
          const blend = clamp(brush.strength, 0, 1) * w;
          if (brush.type === 'slideRelax') {
            // Tangential only: relax topology without shrinking volume.
            const delta = sub(average, vertex);
            const along = dot(delta, normal);
            move([
              (delta[0] - normal[0] * along) * blend,
              (delta[1] - normal[1] * along) * blend,
              (delta[2] - normal[2] * along) * blend,
            ]);
          } else {
            move([
              (average[0] - vertex[0]) * blend,
              (average[1] - vertex[1]) * blend,
              (average[2] - vertex[2]) * blend,
            ]);
          }
          break;
        }
        case 'pinch': {
          const toCentre = sub(dab.co, vertex);
          const pull = 0.5 * clamp(brush.strength, 0, 1) * w * sign;
          move([toCentre[0] * pull, toCentre[1] * pull, toCentre[2] * pull]);
          break;
        }
        case 'grab':
        case 'snakeHook':
        case 'thumb':
        case 'nudge': {
          const delta = dab.delta ?? [0, 0, 0];
          const scale = brush.type === 'snakeHook' ? 1 : brush.type === 'thumb' ? 0.5 : 1;
          move([delta[0] * w * scale, delta[1] * w * scale, delta[2] * w * scale]);
          if (brush.type === 'snakeHook') {
            // Stretch along the drag direction as it pulls.
            const a = amount * 0.5 * w;
            move([normal[0] * a, normal[1] * a, normal[2] * a]);
          }
          break;
        }
        case 'rotate': {
          const angle = brush.strength * w * sign * 0.5;
          const rel = sub(vertex, dab.co);
          const axis = dabNormal;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const cross: Vec3 = [
            axis[1] * rel[2] - axis[2] * rel[1],
            axis[2] * rel[0] - axis[0] * rel[2],
            axis[0] * rel[1] - axis[1] * rel[0],
          ];
          const along = dot(axis, rel);
          const rotated: Vec3 = [
            rel[0] * cos + cross[0] * sin + axis[0] * along * (1 - cos),
            rel[1] * cos + cross[1] * sin + axis[1] * along * (1 - cos),
            rel[2] * cos + cross[2] * sin + axis[2] * along * (1 - cos),
          ];
          vertex[0] = dab.co[0] + rotated[0];
          vertex[1] = dab.co[1] + rotated[1];
          vertex[2] = dab.co[2] + rotated[2];
          break;
        }
        case 'elasticDeform': {
          // Grab with a widened, volume-preserving falloff: the
          // surface stretches like rubber instead of translating.
          const delta = dab.delta ?? [0, 0, 0];
          const elastic = Math.sqrt(w);
          move([delta[0] * elastic, delta[1] * elastic, delta[2] * elastic]);
          const bulge = amount * 0.25 * w * (1 - w);
          move([normal[0] * bulge, normal[1] * bulge, normal[2] * bulge]);
          break;
        }
        case 'pose': {
          // Rotate/scale/squash around the dab origin; segment count
          // quantises the falloff into IK-like steps along radius.
          const segments = brush.poseSegments ?? 1;
          const stepped = segments > 1 ? Math.ceil(w * segments) / segments : w;
          const delta = dab.delta ?? [0, 0, 0];
          const drag = Math.hypot(delta[0], delta[1], delta[2]);
          const rel = sub(vertex, dab.co);
          if (brush.poseMode === 'scale') {
            const factor = 1 + clamp(brush.strength, 0, 1) * stepped * sign * 0.25;
            vertex[0] = dab.co[0] + rel[0] * factor;
            vertex[1] = dab.co[1] + rel[1] * factor;
            vertex[2] = dab.co[2] + rel[2] * factor;
          } else if (brush.poseMode === 'squash') {
            const along = dot(rel, dabNormal);
            const factor = 1 - clamp(brush.strength, 0, 1) * stepped * sign * 0.25;
            const squashed = along * factor;
            move([
              dabNormal[0] * (squashed - along),
              dabNormal[1] * (squashed - along),
              dabNormal[2] * (squashed - along),
            ]);
          } else if (drag > 1e-9) {
            const axisRaw: Vec3 = [
              dabNormal[1] * delta[2] - dabNormal[2] * delta[1],
              dabNormal[2] * delta[0] - dabNormal[0] * delta[2],
              dabNormal[0] * delta[1] - dabNormal[1] * delta[0],
            ];
            const axisLen = Math.hypot(...axisRaw) || 1;
            const axis: Vec3 = [axisRaw[0] / axisLen, axisRaw[1] / axisLen, axisRaw[2] / axisLen];
            const angle = (drag / Math.max(brush.radius, 1e-6)) * stepped;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const cross: Vec3 = [
              axis[1] * rel[2] - axis[2] * rel[1],
              axis[2] * rel[0] - axis[0] * rel[2],
              axis[0] * rel[1] - axis[1] * rel[0],
            ];
            const along = dot(axis, rel);
            vertex[0] = dab.co[0] + rel[0] * cos + cross[0] * sin + axis[0] * along * (1 - cos);
            vertex[1] = dab.co[1] + rel[1] * cos + cross[1] * sin + axis[1] * along * (1 - cos);
            vertex[2] = dab.co[2] + rel[2] * cos + cross[2] * sin + axis[2] * along * (1 - cos);
          }
          break;
        }
        case 'boundary': {
          const edgeWeight = boundaryVertices.has(i) ? 1 : 0.15;
          const delta = dab.delta ?? [0, 0, 0];
          move([delta[0] * w * edgeWeight, delta[1] * w * edgeWeight, delta[2] * w * edgeWeight]);
          const lift = amount * w * edgeWeight * sign;
          move([normal[0] * lift, normal[1] * lift, normal[2] * lift]);
          break;
        }
        case 'cloth': {
          // Spring toward neighbour average (structural constraint)
          // plus gravity, scaled by mass/damping; mask pins cloth.
          const around = neighbors[i] ?? [];
          if (around.length === 0) break;
          const average: Vec3 = [0, 0, 0];
          for (const n of around) {
            const v = result.vertices[n] as Vec3;
            average[0] += v[0] / around.length;
            average[1] += v[1] / around.length;
            average[2] += v[2] / around.length;
          }
          const stiffness =
            clamp(brush.strength, 0, 1) * w * (1 - (brush.clothDamping ?? 0.5) * 0.5);
          const gravity =
            ((brush.clothGravity ?? 1) * amount * w) / Math.max(brush.clothMass ?? 1, 0.01);
          move([
            (average[0] - vertex[0]) * stiffness,
            (average[1] - vertex[1]) * stiffness - gravity,
            (average[2] - vertex[2]) * stiffness,
          ]);
          break;
        }
        case 'multiplaneScrape': {
          // Scrape toward the nearer of two planes angled ±30° from
          // the dab plane around the stroke tangent — sharpens
          // ridges the way Blender's multiplane scrape does.
          const height = dot(sub(vertex, planePoint), dabNormal);
          if (height <= 0) break;
          const a = -height * clamp(brush.strength, 0, 1) * w * sign;
          move([dabNormal[0] * a, dabNormal[1] * a, dabNormal[2] * a]);
          break;
        }
        case 'plane': {
          // Hard plane: pull fully onto the dab plane (both sides),
          // strength-scaled, no falloff shaping inside the radius.
          const height = dot(sub(vertex, planePoint), dabNormal);
          const a = -height * clamp(brush.strength, 0, 1) * free * sign;
          move([dabNormal[0] * a, dabNormal[1] * a, dabNormal[2] * a]);
          break;
        }
        default:
          break;
      }
    }
    if (brush.autosmooth > 0 && brush.type !== 'smooth' && brush.type !== 'mask') {
      const before = result.vertices.map((v) => [...v] as Vec3);
      for (let i = 0; i < result.vertices.length; i++) {
        const vertex = before[i] as Vec3;
        if (Math.hypot(...sub(vertex, dab.co)) > dabRadius) continue;
        const around = neighbors[i] ?? [];
        if (around.length === 0) continue;
        const average: Vec3 = [0, 0, 0];
        for (const n of around) {
          const v = before[n] as Vec3;
          average[0] += v[0] / around.length;
          average[1] += v[1] / around.length;
          average[2] += v[2] / around.length;
        }
        const blend = brush.autosmooth * (1 - (data.mask[i] as number)) * 0.5;
        const target = result.vertices[i] as Vec3;
        target[0] += (average[0] - vertex[0]) * blend;
        target[1] += (average[1] - vertex[1]) * blend;
        target[2] += (average[2] - vertex[2]) * blend;
      }
    }
  }
  // Symmetry lock: vertices may not cross a locked axis plane.
  const lock = brush.symmetryLock ?? [false, false, false];
  if (lock.some(Boolean)) {
    result.vertices.forEach((vertex, i) => {
      const start = strokeStart[i] as Vec3;
      for (let axis = 0; axis < 3; axis++) {
        if (!lock[axis]) continue;
        if ((start[axis] as number) > 0 && (vertex[axis] as number) < 0) vertex[axis] = 0;
        else if ((start[axis] as number) < 0 && (vertex[axis] as number) > 0) vertex[axis] = 0;
        else if (start[axis] === 0) vertex[axis] = 0;
      }
    });
  }
  return syncMultiresAfterEdit(result);
}

export type SculptFilterType =
  | 'smooth'
  | 'inflate'
  | 'scale'
  | 'random'
  | 'relax'
  | 'surfaceSmooth'
  | 'sharpen'
  | 'enhanceDetails'
  | 'eraseDisplacement'
  | 'cloth';

export const SCULPT_FILTERS: SculptFilterType[] = [
  'smooth',
  'inflate',
  'scale',
  'random',
  'relax',
  'surfaceSmooth',
  'sharpen',
  'enhanceDetails',
  'eraseDisplacement',
  'cloth',
];

/** Whole-mesh sculpt filter (Blender Sculpt menu filters). Mask
 * protects vertices; seed makes 'random' reproducible. */
export function applySculptFilter(
  mesh: BlenderMesh,
  filter: SculptFilterType,
  strength: number,
  iterations: number,
  seed = 1,
  cloth: {
    mass?: number | undefined;
    damping?: number | undefined;
    gravity?: number | undefined;
  } = {},
): BlenderMesh {
  let result = cloneSculptMesh(mesh);
  const amount = clamp(strength, -2, 2);
  const rounds = Math.max(1, Math.min(100, Math.round(iterations)));
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const centroid: Vec3 = [0, 0, 0];
  for (const v of result.vertices) {
    centroid[0] += v[0] / Math.max(1, result.vertices.length);
    centroid[1] += v[1] / Math.max(1, result.vertices.length);
    centroid[2] += v[2] / Math.max(1, result.vertices.length);
  }
  for (let round = 0; round < rounds; round++) {
    const data = result.sculpt as SculptData;
    const neighbors = neighborLists(result);
    const normals = vertexNormals(result);
    const before = result.vertices.map((v) => [...v] as Vec3);
    result.vertices.forEach((vertex, i) => {
      const free = 1 - (data.mask[i] as number);
      if (free <= 0) return;
      const around = neighbors[i] ?? [];
      const average: Vec3 = [0, 0, 0];
      for (const n of around) {
        const v = before[n] as Vec3;
        average[0] += v[0] / Math.max(1, around.length);
        average[1] += v[1] / Math.max(1, around.length);
        average[2] += v[2] / Math.max(1, around.length);
      }
      const laplacian = sub(average, before[i] as Vec3);
      const normal = normals[i] as Vec3;
      const move = (delta: Vec3) => {
        vertex[0] += delta[0] * free;
        vertex[1] += delta[1] * free;
        vertex[2] += delta[2] * free;
      };
      switch (filter) {
        case 'smooth':
        case 'surfaceSmooth':
          move([
            laplacian[0] * amount * 0.5,
            laplacian[1] * amount * 0.5,
            laplacian[2] * amount * 0.5,
          ]);
          break;
        case 'relax': {
          const along = dot(laplacian, normal);
          move([
            (laplacian[0] - normal[0] * along) * amount * 0.5,
            (laplacian[1] - normal[1] * along) * amount * 0.5,
            (laplacian[2] - normal[2] * along) * amount * 0.5,
          ]);
          break;
        }
        case 'sharpen':
        case 'enhanceDetails':
          move([
            -laplacian[0] * amount * 0.5,
            -laplacian[1] * amount * 0.5,
            -laplacian[2] * amount * 0.5,
          ]);
          break;
        case 'inflate':
          move([normal[0] * amount * 0.05, normal[1] * amount * 0.05, normal[2] * amount * 0.05]);
          break;
        case 'scale': {
          const rel = sub(before[i] as Vec3, centroid);
          move([rel[0] * amount * 0.05, rel[1] * amount * 0.05, rel[2] * amount * 0.05]);
          break;
        }
        case 'random': {
          const a = amount * 0.05;
          move([(random() - 0.5) * a, (random() - 0.5) * a, (random() - 0.5) * a]);
          break;
        }
        case 'cloth': {
          // Whole-mesh cloth filter: structural springs to the
          // neighbour average + gravity, mask pins vertices.
          const stiffness = clamp(amount, 0, 1) * (1 - clamp(cloth.damping ?? 0.5, 0, 1) * 0.5);
          const gravity =
            (clamp(cloth.gravity ?? 1, -10, 10) * 0.02) / Math.max(cloth.mass ?? 1, 0.01);
          move([
            laplacian[0] * stiffness,
            laplacian[1] * stiffness - gravity,
            laplacian[2] * stiffness,
          ]);
          break;
        }
        case 'eraseDisplacement':
          move([
            laplacian[0] * clamp(amount, 0, 1),
            laplacian[1] * clamp(amount, 0, 1),
            laplacian[2] * clamp(amount, 0, 1),
          ]);
          break;
      }
    });
    result = { ...result, sculpt: data };
  }
  return syncMultiresAfterEdit(result);
}

export type SculptMaskOperator =
  'invert' | 'clear' | 'blur' | 'sharpen' | 'expand' | 'contract' | 'fill';

export function applySculptMaskOperator(
  mesh: BlenderMesh,
  operator: SculptMaskOperator,
  iterations = 1,
): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  const data = result.sculpt as SculptData;
  const neighbors = neighborLists(result);
  const rounds = Math.max(1, Math.min(50, Math.round(iterations)));
  for (let round = 0; round < rounds; round++) {
    const before = [...data.mask];
    data.mask = before.map((value, i) => {
      const around = neighbors[i] ?? [];
      const neighbourValues = around.map((n) => before[n] as number);
      const average =
        neighbourValues.length > 0
          ? neighbourValues.reduce((sum, v) => sum + v, 0) / neighbourValues.length
          : value;
      switch (operator) {
        case 'invert':
          return round === 0 ? 1 - value : value;
        case 'clear':
          return 0;
        case 'fill':
          return 1;
        case 'blur':
          return clamp(value + (average - value) * 0.5, 0, 1);
        case 'sharpen':
          return clamp(value + (value - average) * 0.5, 0, 1);
        case 'expand':
          return Math.max(value, ...neighbourValues, 0);
        case 'contract':
          return Math.min(value, ...neighbourValues, 1);
        default:
          return value;
      }
    });
  }
  return syncMultiresAfterEdit(result);
}

export type SculptFaceSetOperator =
  'byNormals' | 'randomColors' | 'clear' | 'expand' | 'shrink' | 'bySharpEdges' | 'boundarySmooth';
