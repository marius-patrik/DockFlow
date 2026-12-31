import { direction } from './evaluate-surface-direction';
import { evaluateSurfacePoint } from './evaluate-surface-point';
import type { BlenderMesh, BlenderSurface, Vec3 } from './scene-types';

/** Sample the surface into a quad grid mesh. Cyclic directions wrap
 * face indices (no duplicated seam vertices), so closed surfaces are
 * watertight grids. */
export function evaluateSurfaceMesh(surface: BlenderSurface): BlenderMesh | null {
  if (surface.pointsU < 2 || surface.pointsV < 2) return null;
  if (surface.points.length !== surface.pointsU * surface.pointsV) return null;
  const du = direction(surface.pointsU, surface.orderU, surface.cyclicU, surface.endpointU);
  const dv = direction(surface.pointsV, surface.orderV, surface.cyclicV, surface.endpointV);
  const stepsU = Math.max(1, du.segments * Math.max(1, surface.resolutionU));
  const stepsV = Math.max(1, dv.segments * Math.max(1, surface.resolutionV));
  const cols = surface.cyclicU ? stepsU : stepsU + 1;
  const rows = surface.cyclicV ? stepsV : stepsV + 1;
  const vertices: Vec3[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      vertices.push(evaluateSurfacePoint(surface, i / stepsU, j / stepsV));
    }
  }
  const faces: number[][] = [];
  for (let j = 0; j < stepsV; j++) {
    for (let i = 0; i < stepsU; i++) {
      const a = j * cols + i;
      const b = j * cols + ((i + 1) % cols);
      const c = ((j + 1) % rows) * cols + ((i + 1) % cols);
      const d = ((j + 1) % rows) * cols + i;
      if (a !== b && b !== c && c !== d && d !== a) faces.push([a, d, c, b]);
    }
  }
  return { vertices, faces, shadeSmooth: true };
}
