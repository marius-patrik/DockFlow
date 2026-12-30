import type { CadFormBody } from '../../cad-types';
import { add } from './add';
import { cloneBody } from './clone-body';
import { finite } from './finite';
import type { Vec3 } from './form-types';
import { length } from './length';
import { scale } from './scale';
import { sub } from './sub';

/** Pull form vertices toward the nearest reference (scan) points. */
export function pullForm(
  body: CadFormBody,
  referencePoints: Vec3[],
  strength = 1,
): { body: CadFormBody; warnings: string[] } {
  const references = (referencePoints ?? []).filter(
    (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite),
  );
  if (!references.length) {
    return { body: cloneBody(body), warnings: ['pull needs reference points'] };
  }
  const amount = Math.min(1, Math.max(0, finite(strength, 1)));
  const vertices = body.vertices.map((vertex) => {
    const nearest = references.reduce((best, point) =>
      length(sub(point, vertex)) < length(sub(best, vertex)) ? point : best,
    );
    return add(vertex, scale(sub(nearest, vertex), amount));
  });
  return { body: { ...cloneBody(body), vertices }, warnings: [] };
}
