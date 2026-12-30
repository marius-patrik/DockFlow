import { finite } from './transform-again-finite';
import type { DialogTransform } from './transform-system';

export function validSpec(spec: DialogTransform): boolean {
  switch (spec.kind) {
    case 'move':
      return finite(spec.dx, spec.dy) && (spec.dx !== 0 || spec.dy !== 0);
    case 'rotate':
      return finite(spec.angle) && spec.angle % 360 !== 0;
    case 'reflect':
      return spec.axis === 'angle' ? finite(spec.angle) : true;
    case 'scale':
      return (
        finite(spec.scaleX, spec.scaleY) &&
        spec.scaleX !== 0 &&
        spec.scaleY !== 0 &&
        !(spec.scaleX === 100 && spec.scaleY === 100)
      );
    case 'shear':
      return finite(spec.angle) && spec.angle !== 0;
  }
}
