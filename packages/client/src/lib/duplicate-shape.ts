import { newSlideId, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function duplicateShape(shape: SlideShape): SlideShape {
  return { ...shape, id: newSlideId(), x: shape.x + 0.3, y: shape.y + 0.3, role: 'none' };
}
