import { newSlideId, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export const freshShape = (shape: SlideShape, offset: number): SlideShape => ({
  ...shape,
  id: newSlideId(),
  role: 'none',
  x: shape.x + offset,
  y: shape.y + offset,
});
