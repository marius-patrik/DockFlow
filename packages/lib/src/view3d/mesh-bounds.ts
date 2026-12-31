import type { ModelMesh, Vec3 } from '../model-mesh';

/** Axis-aligned bounds over model meshes, or null when no vertices. */
export function meshBounds(meshes: ModelMesh[]): { min: Vec3; max: Vec3 } | null {
  let min: Vec3 | null = null;
  let max: Vec3 | null = null;
  for (const mesh of meshes)
    for (const v of mesh.vertices) {
      if (!min || !max) {
        min = [...v];
        max = [...v];
        continue;
      }
      for (let i = 0; i < 3; i += 1) {
        min[i] = Math.min(min[i]!, v[i]!);
        max[i] = Math.max(max[i]!, v[i]!);
      }
    }
  return min && max ? { min, max } : null;
}
