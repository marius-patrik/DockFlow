import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types/object-types';
import { syncMultiresAfterEdit } from '@/lib/blender/sync-multires-after-edit';
import { cloneSculptMesh } from './clone-sculpt-mesh';
import { dot } from './dot';
import { neighborLists } from './neighbor-lists';
import type { SculptFilterType } from './sculpt-filter-types';
import { clamp, type SculptData } from './sculpt-types';
import { sub } from './sub';
import { vertexNormals } from './vertex-normals';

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
