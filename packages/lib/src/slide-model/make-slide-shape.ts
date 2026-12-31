import type { z } from 'zod';
import { newSlideId } from './new-slide-id';
import { type SlideShape, slideShapeSchema } from './part-01';

/** A shape with every model default filled in; callers override what differs. */
export function makeSlideShape(partial: Partial<z.input<typeof slideShapeSchema>>): SlideShape {
  return slideShapeSchema.parse({
    id: newSlideId(),
    kind: 'text',
    x: 1,
    y: 1,
    w: 4,
    h: 1,
    ...partial,
  });
}
