import type { BlenderMesh, BlenderPaintData, Vec3 } from '../scene-types';
import { vertexNormals } from '../sculpt';
import { syncMultiresAfterEdit } from '../sync-multires-after-edit';
import { clampColor } from './clamp-color';
import { clonePaintMesh } from './clone-paint-mesh';
import { ensureGroup } from './ensure-group';
import { neighborLists } from './neighbor-lists';
import { normalizeVertex } from './normalize-vertex';
import { clamp, type PaintOperator, type PaintOperatorOptions } from './paint-types';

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
