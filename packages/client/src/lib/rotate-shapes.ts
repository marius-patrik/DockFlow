import type { RotateMode } from '@dockflow/plugin-slide/functions/slide-drawing';
import { type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Rotate 90° L/R or flip the given shapes (exact angle lives on the shape). */
export function rotateShapes(shapes: SlideShape[], ids: string[], mode: RotateMode): SlideShape[] {
  return shapes.map((shape) => {
    if (!ids.includes(shape.id)) return shape;
    switch (mode) {
      case 'right90':
        return { ...shape, rotation: (shape.rotation + 90) % 360 };
      case 'left90':
        return { ...shape, rotation: (shape.rotation + 270) % 360 };
      case 'flipH':
        return { ...shape, flipH: !shape.flipH };
      case 'flipV':
        return { ...shape, flipV: !shape.flipV };
      default:
        return shape;
    }
  });
}
