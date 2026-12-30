import type { Paint } from './model';
import type { DialogTransform } from './transform-system';

/** Transform only the fill paint (pattern tile / gradient vector). */
export function transformPaintOnly(paint: Paint, spec: DialogTransform): Paint {
  if (paint.type === 'pattern') {
    switch (spec.kind) {
      case 'move':
        return { ...paint, offsetX: paint.offsetX + spec.dx, offsetY: paint.offsetY + spec.dy };
      case 'rotate':
        return { ...paint, rotation: paint.rotation + spec.angle };
      case 'reflect':
        return {
          ...paint,
          rotation: -paint.rotation + (spec.axis === 'angle' ? 2 * (spec.angle ?? 0) : 0),
          scaleX: spec.axis === 'vertical' ? -(paint.scaleX ?? 1) : paint.scaleX,
          scaleY: spec.axis === 'horizontal' ? -(paint.scaleY ?? 1) : paint.scaleY,
        };
      case 'scale':
        return {
          ...paint,
          scale: paint.scale * Math.sqrt(Math.abs((spec.scaleX * spec.scaleY) / 10000)),
          scaleX: (paint.scaleX ?? 1) * (spec.scaleX / 100),
          scaleY: (paint.scaleY ?? 1) * (spec.scaleY / 100),
        };
      case 'shear':
        return { ...paint, rotation: paint.rotation + spec.angle };
    }
  }
  if (paint.type === 'gradient') {
    const rotateVector = (degrees: number): Paint => {
      if (!paint.vector) return { ...paint, angle: paint.angle + degrees };
      const cx = (paint.vector.x1 + paint.vector.x2) / 2;
      const cy = (paint.vector.y1 + paint.vector.y2) / 2;
      const r = (degrees * Math.PI) / 180;
      const rot = (x: number, y: number) => ({
        x: cx + (x - cx) * Math.cos(r) - (y - cy) * Math.sin(r),
        y: cy + (x - cx) * Math.sin(r) + (y - cy) * Math.cos(r),
      });
      const p1 = rot(paint.vector.x1, paint.vector.y1);
      const p2 = rot(paint.vector.x2, paint.vector.y2);
      return {
        ...paint,
        angle: paint.angle + degrees,
        vector: { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y },
      };
    };
    switch (spec.kind) {
      case 'rotate':
        return rotateVector(spec.angle);
      case 'reflect':
        return rotateVector(spec.axis === 'horizontal' ? 180 : 0);
      case 'scale':
        return paint.vector
          ? {
              ...paint,
              vector: {
                x1: 0.5 + (paint.vector.x1 - 0.5) * (spec.scaleX / 100),
                y1: 0.5 + (paint.vector.y1 - 0.5) * (spec.scaleY / 100),
                x2: 0.5 + (paint.vector.x2 - 0.5) * (spec.scaleX / 100),
                y2: 0.5 + (paint.vector.y2 - 0.5) * (spec.scaleY / 100),
              },
            }
          : paint;
      default:
        return paint;
    }
  }
  return paint;
}
