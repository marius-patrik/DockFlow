import type { CadAxis, CadFormOperation, CadFormSelectionMode } from '../../cad-types';
import { add } from './add';
import { centroid } from './centroid';
import { finite } from './finite';
import { FORM_SELECTION_MODES, type FormNet, type FormState, type Vec3 } from './form-types';
import { length } from './length';
import { mirrorPoint } from './mirror-point';
import { netSelectionVertices } from './net-selection-vertices';
import { rotate } from './rotate';
import { scale } from './scale';
import { sub } from './sub';
import { vec } from './vec';

export function applyEdit(
  net: FormNet,
  op: Extract<CadFormOperation, { op: 'edit' }>,
  state: FormState,
  warnings: string[],
): void {
  const mode = FORM_SELECTION_MODES.includes(op.selectionMode as CadFormSelectionMode)
    ? (op.selectionMode as CadFormSelectionMode)
    : 'vertex';
  const selected = netSelectionVertices(net, op.selection ?? [], mode);
  if (selected.length === 0) {
    warnings.push('edit operation has an empty selection');
    return;
  }
  const pivot = centroid(selected.map((i) => net.vertices[i] as Vec3));
  const translation = vec(op.translation, [0, 0, 0]);
  const scaleFactors = vec(op.scale, [1, 1, 1]);
  const axis: CadAxis = op.rotationAxis === 'x' || op.rotationAxis === 'y' ? op.rotationAxis : 'z';
  const angle = finite(op.rotationAngle, 0);
  const falloff = Math.max(0, finite(op.falloffRadius, 0));
  const transform = (p: Vec3): Vec3 => {
    const scaled: Vec3 = [
      pivot[0] + (p[0] - pivot[0]) * scaleFactors[0],
      pivot[1] + (p[1] - pivot[1]) * scaleFactors[1],
      pivot[2] + (p[2] - pivot[2]) * scaleFactors[2],
    ];
    return add(rotate(scaled, axis, angle, pivot), translation);
  };
  const selectedSet = new Set(selected);
  const moved = new Map<number, Vec3>();
  net.vertices.forEach((p, i) => {
    let weight = selectedSet.has(i) ? 1 : 0;
    if (weight === 0 && falloff > 0) {
      const nearest = Math.min(...selected.map((s) => length(sub(p, net.vertices[s] as Vec3))));
      if (nearest < falloff) {
        const t = 1 - nearest / falloff;
        weight = t * t * (3 - 2 * t); // smoothstep soft modification
      }
    }
    if (weight > 0) moved.set(i, add(p, scale(sub(transform(p), p), weight)));
  });
  for (const [i, p] of moved) net.vertices[i] = p;
  if (state.symmetry) {
    // Mirror the displacement onto counterpart vertices.
    for (const [i, p] of moved) {
      const target = mirrorPoint(p, state.symmetry);
      let best = -1;
      let bestDistance = Number.POSITIVE_INFINITY;
      net.vertices.forEach((q, j) => {
        if (j === i || moved.has(j)) return;
        const d = length(sub(q, target));
        if (d < bestDistance) {
          bestDistance = d;
          best = j;
        }
      });
      if (best >= 0 && bestDistance < 1e-6 + falloff) net.vertices[best] = target;
    }
  }
}
