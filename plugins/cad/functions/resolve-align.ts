import type { CadAlignFace, CadAlignFeature, CadAxis } from '../cad-types';
import { ALIGN_FACES, type BBox, PULL_AXES, type ResolvedAlign, type Vec3 } from './modify';
import { axisIndex } from './modify-axis-index';
import { finite } from './modify-finite';

export function resolveAlign(feature: Partial<CadAlignFeature>, bbox?: BBox): ResolvedAlign {
  const warnings: string[] = [];
  const axis = PULL_AXES.includes(feature.axis as CadAxis) ? (feature.axis as CadAxis) : 'z';
  const face = ALIGN_FACES.includes(feature.face as CadAlignFace)
    ? (feature.face as CadAlignFace)
    : 'min';
  const target = finite(feature.target, 0);
  const translation: Vec3 = [0, 0, 0];
  if (!bbox) {
    warnings.push('align needs body bounds to resolve a translation');
  } else {
    const i = axisIndex(axis);
    const current =
      face === 'min' ? bbox.min[i] : face === 'max' ? bbox.max[i] : (bbox.min[i] + bbox.max[i]) / 2;
    translation[i] = target - current;
  }
  return { axis, face, target, translation, warnings };
}
