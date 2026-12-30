import type { CadAxis, CadFormBody, CadFormSelectionMode } from '../../cad-types';
import { add } from './add';
import { centroid } from './centroid';
import { cloneBody } from './clone-body';
import { finite } from './finite';
import type { Vec3 } from './form-types';
import { length } from './length';
import { rotateAbout } from './rotate-about';
import { scale } from './scale';
import { selectionVertices } from './selection-vertices';
import { sub } from './sub';

/**
 * Edit form: translate/rotate/scale the selection about its
 * centroid (the triad), soft-modification falloff radius (mm)
 * blending neighbours in with a smoothstep weight.
 */
export function editForm(
  body: CadFormBody,
  edit: {
    mode?: CadFormSelectionMode | undefined;
    ids?: number[] | undefined;
    translate?: Vec3 | undefined;
    rotateDeg?: number | undefined;
    axis?: CadAxis | undefined;
    scaleFactor?: number | undefined;
    falloffMm?: number | undefined;
  },
): { body: CadFormBody; warnings: string[] } {
  const warnings: string[] = [];
  const selected = selectionVertices(body, edit.mode ?? 'vertex', edit.ids ?? []);
  if (!selected.length) {
    warnings.push('edit form needs a face, edge or vertex selection');
    return { body: cloneBody(body), warnings };
  }
  const centre = centroid(selected.map((i) => body.vertices[i] as Vec3));
  const falloff = Math.max(0, finite(edit.falloffMm, 0));
  const translate = edit.translate ?? [0, 0, 0];
  const rotateDeg = finite(edit.rotateDeg, 0);
  const scaleFactor = Math.max(0.01, finite(edit.scaleFactor, 1));
  const axis = edit.axis ?? 'z';
  const vertices = body.vertices.map((vertex, index) => {
    let weight = selected.includes(index) ? 1 : 0;
    if (!weight && falloff > 0) {
      const nearest = Math.min(
        ...selected.map((i) => length(sub(vertex, body.vertices[i] as Vec3))),
      );
      const t = Math.min(1, Math.max(0, 1 - nearest / falloff));
      weight = t * t * (3 - 2 * t);
    }
    if (!weight) return vertex;
    let moved = add(vertex, scale(translate, weight));
    if (rotateDeg) moved = rotateAbout(moved, centre, axis, rotateDeg * weight);
    if (scaleFactor !== 1) {
      const factor = 1 + (scaleFactor - 1) * weight;
      moved = add(centre, scale(sub(moved, centre), factor));
    }
    return moved;
  });
  return { body: { ...cloneBody(body), vertices }, warnings };
}
