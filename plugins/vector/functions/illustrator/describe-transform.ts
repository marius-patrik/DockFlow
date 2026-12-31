import type { DialogTransform } from './transform-system';

/** Menu label, e.g. `Transform Again: Rotate 90°`. */
export function describeTransform(spec: DialogTransform): string {
  switch (spec.kind) {
    case 'move':
      return `Move ${spec.dx}, ${spec.dy}`;
    case 'rotate':
      return `Rotate ${spec.angle}°`;
    case 'reflect':
      return spec.axis === 'angle' ? `Reflect ${spec.angle ?? 0}° axis` : `Reflect ${spec.axis}`;
    case 'scale':
      return `Scale ${spec.scaleX}% × ${spec.scaleY}%`;
    case 'shear':
      return `Shear ${spec.angle}° ${spec.axis}`;
  }
}
