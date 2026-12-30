import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Extra transform for 3-D rotation, appended to rotate/flip. */
export function shapeTransform3d(shape: SlideShape): string {
  if (!shape.shapeRotation3d && !shape.shapeRotation3dY) return '';
  return ` perspective(700px) rotateX(${shape.shapeRotation3d}deg) rotateY(${shape.shapeRotation3dY}deg)`;
}
