import { faceNormal } from '../face-normal';
import { hash01 } from '../geometry-nodes';
import type { BlenderMesh, BlenderParticleSystem, Vec3 } from '../scene-types';
import { add } from './add';
import { clamp } from './clamp';
import { fanTriangles } from './fan-triangles';
import { meshBounds } from './mesh-bounds';
import type { EmissionSample } from './particle-catalogue';
import { scale } from './scale';
import { vertexGroupWeights } from './vertex-group-weights';
import { vertexNormals } from './vertex-normals';

export function sampleEmission(
  mesh: BlenderMesh,
  system: BlenderParticleSystem,
  index: number,
): EmissionSample {
  const { settings, seed } = system;
  const density = vertexGroupWeights(mesh, settings.densityGroup);
  const lengthGroup = vertexGroupWeights(mesh, settings.lengthGroup);
  const weightAt = (weights: number[] | null, vertex: number): number =>
    weights ? clamp(weights[vertex] ?? 0, 0, 1, 0) : 1;
  let u = hash01(seed, index, 1);
  let v = hash01(seed, index, 2);
  if (settings.distribution === 'grid') {
    u = Math.floor(u * 8) / 8 + 1 / 16;
    v = Math.floor(v * 8) / 8 + 1 / 16;
  } else if (settings.distribution === 'jittered') {
    u = (u + (index % 97) / 97) % 1;
    v = (v + ((index * 31) % 89) / 89) % 1;
  }

  if (settings.emitFrom === 'verts' && mesh.vertices.length) {
    const vertex =
      settings.distribution === 'random'
        ? Math.floor(hash01(seed, index, 3) * mesh.vertices.length) % mesh.vertices.length
        : index % mesh.vertices.length;
    const normals = vertexNormals(mesh);
    return {
      position: [...(mesh.vertices[vertex] as Vec3)],
      normal: normals[vertex] ?? [0, 1, 0],
      densityWeight: weightAt(density, vertex),
      lengthWeight: weightAt(lengthGroup, vertex),
    };
  }

  if (settings.emitFrom === 'volume' || !mesh.faces.length) {
    const bounds = meshBounds(mesh);
    return {
      position: [
        bounds.min[0] + u * (bounds.max[0] - bounds.min[0]),
        bounds.min[1] + v * (bounds.max[1] - bounds.min[1]),
        bounds.min[2] + hash01(seed, index, 4) * (bounds.max[2] - bounds.min[2]),
      ],
      normal: [0, 1, 0],
      densityWeight: 1,
      lengthWeight: 1,
    };
  }

  // Area-weighted face sampling over fan triangles.
  const triangles = fanTriangles(mesh);
  const totalArea = triangles.reduce((sum, tri) => sum + tri.area, 0) || 1;
  let target = hash01(seed, index, 5) * totalArea;
  let tri = triangles[triangles.length - 1] as (typeof triangles)[number];
  for (const candidate of triangles) {
    target -= candidate.area;
    if (target <= 0) {
      tri = candidate;
      break;
    }
  }
  const rootU = Math.sqrt(u);
  const bary: Vec3 = [1 - rootU, rootU * (1 - v), rootU * v];
  const position = add(
    add(scale(mesh.vertices[tri.a] as Vec3, bary[0]), scale(mesh.vertices[tri.b] as Vec3, bary[1])),
    scale(mesh.vertices[tri.c] as Vec3, bary[2]),
  );
  const weighted = (weights: number[] | null): number =>
    weights
      ? bary[0] * weightAt(weights, tri.a) +
        bary[1] * weightAt(weights, tri.b) +
        bary[2] * weightAt(weights, tri.c)
      : 1;
  return {
    position,
    normal: faceNormal(mesh, mesh.faces[tri.face] as number[]),
    densityWeight: weighted(density),
    lengthWeight: weighted(lengthGroup),
  };
}
