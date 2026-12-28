/** Part 3 of 3 — split from ../sculpt.ts; entry re-exports all parts. */

import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types/part-01';
import { syncMultiresAfterEdit } from '@/lib/blender/sculpt-multires';
import { faceNormal } from '../mesh-geometry';
import type { BlenderMesh, Vec3 } from '../scene-types';
import { syncMultiresAfterEdit } from '../sculpt-multires';
import type { SculptData } from './part-01';
import { clamp, cloneSculptMesh, neighborLists, sculptDataOf } from './part-01';
import type { SculptFaceSetOperator } from './part-02';

/** Face-set assignment: by dominant normal axis (6 sets), seeded
 * random sets, clear, and grow/shrink of the active set across
 * face adjacency. */
export function applySculptFaceSetOperator(
  mesh: BlenderMesh,
  operator: SculptFaceSetOperator,
  options: {
    seed?: number | undefined;
    count?: number | undefined;
    activeId?: number | undefined;
    angleDegrees?: number | undefined;
    iterations?: number | undefined;
  } = {},
): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  const data = result.sculpt as SculptData;
  if (operator === 'clear') {
    data.faceSets = data.faceSets.map(() => 0);
    return syncMultiresAfterEdit(result);
  }
  if (operator === 'byNormals') {
    data.faceSets = result.faces.map((face) => {
      const n = faceNormal(result, face);
      const axis = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])].indexOf(
        Math.max(Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])),
      );
      return axis * 2 + ((n[axis] as number) >= 0 ? 1 : 2);
    });
    return syncMultiresAfterEdit(result);
  }
  if (operator === 'bySharpEdges') {
    // Flood-fill face sets across edges whose dihedral angle is at
    // or below the threshold; sharp edges become set boundaries.
    const threshold = Math.cos((clamp(options.angleDegrees ?? 30, 0, 180) * Math.PI) / 180);
    const edgeFaces = new Map<string, number[]>();
    result.faces.forEach((face, faceIndex) => {
      for (let i = 0; i < face.length; i++) {
        const a = face[i] as number;
        const b = face[(i + 1) % face.length] as number;
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), faceIndex]);
      }
    });
    const normals = result.faces.map((face) => faceNormal(result, face));
    const adjacent = result.faces.map(() => [] as number[]);
    for (const faces of edgeFaces.values()) {
      if (faces.length !== 2) continue;
      const [f, g] = faces as [number, number];
      const alignment =
        (normals[f] as Vec3)[0] * (normals[g] as Vec3)[0] +
        (normals[f] as Vec3)[1] * (normals[g] as Vec3)[1] +
        (normals[f] as Vec3)[2] * (normals[g] as Vec3)[2];
      if (alignment >= threshold) {
        adjacent[f]?.push(g);
        adjacent[g]?.push(f);
      }
    }
    const assigned = result.faces.map(() => 0);
    let nextId = 1;
    for (let start = 0; start < result.faces.length; start++) {
      if (assigned[start] !== 0) continue;
      const queue = [start];
      assigned[start] = nextId;
      while (queue.length > 0) {
        const current = queue.pop() as number;
        for (const neighbour of adjacent[current] ?? []) {
          if (assigned[neighbour] === 0) {
            assigned[neighbour] = nextId;
            queue.push(neighbour);
          }
        }
      }
      nextId++;
    }
    data.faceSets = assigned;
    return syncMultiresAfterEdit(result);
  }
  if (operator === 'boundarySmooth') {
    // Relax only vertices on face-set boundaries toward their
    // neighbour average; mask protects, interiors stay put.
    const boundary = new Set<number>();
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
      if (new Set(faces.map((f) => data.faceSets[f])).size > 1) {
        for (const v of key.split('-').map(Number)) boundary.add(v);
      }
    }
    const neighbors = neighborLists(result);
    const rounds = Math.max(1, Math.min(50, Math.round(options.iterations ?? 1)));
    for (let round = 0; round < rounds; round++) {
      const before = result.vertices.map((v) => [...v] as Vec3);
      for (const i of boundary) {
        const around = neighbors[i] ?? [];
        if (around.length === 0) continue;
        const average: Vec3 = [0, 0, 0];
        for (const n of around) {
          const v = before[n] as Vec3;
          average[0] += v[0] / around.length;
          average[1] += v[1] / around.length;
          average[2] += v[2] / around.length;
        }
        const blend = 0.5 * (1 - (data.mask[i] as number));
        const vertex = result.vertices[i] as Vec3;
        const origin = before[i] as Vec3;
        vertex[0] = origin[0] + (average[0] - origin[0]) * blend;
        vertex[1] = origin[1] + (average[1] - origin[1]) * blend;
        vertex[2] = origin[2] + (average[2] - origin[2]) * blend;
      }
    }
    return syncMultiresAfterEdit(result);
  }
  if (operator === 'randomColors') {
    let state = (options.seed ?? 1) >>> 0 || 1;
    const count = Math.max(1, Math.min(64, Math.round(options.count ?? 8)));
    data.faceSets = data.faceSets.map(() => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return 1 + Math.floor((state / 4294967296) * count);
    });
    return syncMultiresAfterEdit(result);
  }
  // expand / shrink across shared edges
  const activeId = Math.max(1, Math.round(options.activeId ?? 1));
  const edgeFaces = new Map<string, number[]>();
  result.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), faceIndex]);
    }
  });
  const adjacent = result.faces.map(() => new Set<number>());
  for (const faces of edgeFaces.values()) {
    for (const f of faces) for (const g of faces) if (f !== g) adjacent[f]?.add(g);
  }
  const before = [...data.faceSets];
  data.faceSets = before.map((id, i) => {
    const neighbourIds = [...(adjacent[i] ?? [])].map((n) => before[n] as number);
    if (operator === 'expand') {
      return id !== activeId && neighbourIds.includes(activeId) ? activeId : id;
    }
    return id === activeId && neighbourIds.some((n) => n !== activeId) ? 0 : id;
  });
  return syncMultiresAfterEdit(result);
}

export interface SculptStatistics {
  vertexCount: number;
  faceCount: number;
  maskedVertices: number;
  maskCoverage: number;
  faceSetCount: number;
  paintedVertices: number;
  hiddenFaces: number;
}

export function sculptStatistics(mesh: BlenderMesh): SculptStatistics {
  const data = sculptDataOf(mesh);
  const masked = data.mask.filter((v) => v > 0.01).length;
  return {
    vertexCount: mesh.vertices.length,
    faceCount: mesh.faces.length,
    maskedVertices: masked,
    maskCoverage: mesh.vertices.length ? masked / mesh.vertices.length : 0,
    faceSetCount: new Set(data.faceSets.filter((id) => id > 0)).size,
    paintedVertices: data.colors.filter((c) => c[0] < 0.99 || c[1] < 0.99 || c[2] < 0.99).length,
    hiddenFaces: (data.hiddenFaces ?? []).filter(Boolean).length,
  };
}
