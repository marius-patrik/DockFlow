import { faceCentroid } from './face-centroid';
import { pointInLasso } from './point-in-lasso';
import type { BlenderMesh, Vec3 } from './scene-types';
import { cloneSculptMesh, sculptDataOf } from './sculpt';
import type { SculptHideOperator } from './sculpt-advanced';

/** Hide/show faces (viewport skips hidden faces; geometry and
 * sculpt data are untouched). hideBox hides faces whose centroid
 * is inside the given axis-aligned box. */
export function applySculptHide(
  mesh: BlenderMesh,
  operator: SculptHideOperator,
  options: {
    faceSetId?: number | undefined;
    min?: Vec3 | undefined;
    max?: Vec3 | undefined;
    polygon?: Vec3[] | undefined;
    normal?: Vec3 | undefined;
  } = {},
): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  const data = sculptDataOf(result);
  result.sculpt = data;
  const hidden = data.hiddenFaces ?? result.faces.map(() => false);
  if (operator === 'showAll') data.hiddenFaces = hidden.map(() => false);
  else if (operator === 'invertHidden') data.hiddenFaces = hidden.map((h) => !h);
  else if (operator === 'hideFaceSet') {
    const id = Math.max(0, Math.round(options.faceSetId ?? 1));
    data.hiddenFaces = hidden.map((h, i) => h || data.faceSets[i] === id);
  } else if (operator === 'hideOtherFaceSets') {
    // Auto-hide: keep only the active face set visible.
    const id = Math.max(0, Math.round(options.faceSetId ?? 1));
    data.hiddenFaces = hidden.map((h, i) => h || data.faceSets[i] !== id);
  } else if (operator === 'hideLasso') {
    data.hiddenFaces = hidden.map((h, i) => {
      if (h) return true;
      const centroid = faceCentroid(result, result.faces[i] as number[]);
      return pointInLasso(centroid, options.polygon ?? [], options.normal ?? [0, 0, 1]);
    });
  } else {
    const min = options.min ?? [-0.5, -0.5, -0.5];
    const max = options.max ?? [0.5, 0.5, 0.5];
    data.hiddenFaces = hidden.map((h, i) => {
      if (h) return true;
      const c = faceCentroid(result, result.faces[i] as number[]);
      return c.every(
        (value, axis) => value >= (min[axis] as number) && value <= (max[axis] as number),
      );
    });
  }
  return result;
}
