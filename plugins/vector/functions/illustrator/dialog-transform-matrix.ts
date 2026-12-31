import type { Vec } from './model';
import type { Matrix } from './path-ops';
import { reflectAngleMatrix } from './reflect-angle-matrix';
import { rotateMatrix } from './rotate-matrix';
import { scaleMatrix } from './scale-matrix';
import { shearMatrix } from './shear-matrix';
import type { DialogTransform } from './transform-system';
import { translateMatrix } from './translate-matrix';

export function dialogTransformMatrix(spec: DialogTransform, pivot: Vec): Matrix {
  switch (spec.kind) {
    case 'move':
      return translateMatrix(spec.dx, spec.dy);
    case 'rotate':
      return rotateMatrix(spec.angle, pivot);
    case 'reflect':
      if (spec.axis === 'angle') return reflectAngleMatrix(spec.angle ?? 0, pivot);
      // Illustrator: Horizontal flips across a horizontal axis (top↔bottom).
      return scaleMatrix(
        spec.axis === 'vertical' ? -1 : 1,
        spec.axis === 'horizontal' ? -1 : 1,
        pivot,
      );
    case 'scale':
      return scaleMatrix(spec.scaleX / 100, spec.scaleY / 100, pivot);
    case 'shear':
      return shearMatrix(spec.angle, spec.axis, pivot);
  }
}
