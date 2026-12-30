import type { CadFormBody } from '../../cad-types';
import { clampInt } from './clamp-int';
import { expandFormSymmetry } from './expand-form-symmetry';
import { subdivideFormBody } from './subdivide-form-body';

/** Interpolate: limit-surface approximation via subdivision levels. */
export function interpolateFormBody(body: CadFormBody, levels = 2) {
  const expanded = expandFormSymmetry(body);
  const smooth = subdivideFormBody(expanded, clampInt(levels, 2, 1, 4));
  return {
    body: smooth,
    controlVertices: expanded.vertices.length,
    limitVertices: smooth.vertices.length,
    limitFaces: smooth.faces.length,
  };
}
