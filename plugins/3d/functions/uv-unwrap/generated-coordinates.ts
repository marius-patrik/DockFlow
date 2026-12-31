import type { BlenderMesh, Vec3 } from '../scene-types';
import { meshBounds } from './mesh-bounds';
import { EPS } from './uv-unwrap-types';

/** Generated coordinates fallback: per-vertex bounding-box
 * normalised position (Blender's Generated texture coordinate). */
export function generatedCoordinates(mesh: BlenderMesh): Vec3[] {
  const { min, size } = meshBounds(mesh);
  return mesh.vertices.map(
    (vertex) =>
      [0, 1, 2].map((axis) =>
        (size[axis] as number) > EPS
          ? ((vertex[axis] as number) - (min[axis] as number)) / (size[axis] as number)
          : 0.5,
      ) as Vec3,
  );
}
