import { newSlideId } from '@dockflow/lib/slide/slide-model/new-slide-id';
import { type SlideShape, slideShapeSchema } from '@dockflow/lib/slide/slide-model/part-01';
import type { z } from 'zod';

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
