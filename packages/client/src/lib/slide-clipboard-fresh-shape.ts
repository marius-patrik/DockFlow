import { newSlideId, type SlideShape } from './slide-model';

export const freshShape = (shape: SlideShape, offset: number): SlideShape => ({
  ...shape,
  id: newSlideId(),
  role: 'none',
  x: shape.x + offset,
  y: shape.y + offset,
});
