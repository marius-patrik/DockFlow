import type { BlenderMesh, BlenderPaintData, Vec3 } from '../scene-types';
import { sculptDataOf, vertexNormals } from '../sculpt';
import { syncMultiresAfterEdit } from '../sculpt-multires';
import type { PaintOperator, PaintOperatorOptions } from './part-01';
import {
  clamp,
  clampColor,
  clonePaintMesh,
  ensureGroup,
  neighborLists,
  normalizeVertex,
  paintDataOf,
} from './part-01';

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
        if (data.activeGroup === group.name) {
          const nextActive = data.vertexGroups[0]?.name;
          if (nextActive) data.activeGroup = nextActive;
          else delete data.activeGroup;
        }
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
