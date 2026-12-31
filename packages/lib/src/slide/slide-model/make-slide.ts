import { newSlideId } from '@dockflow/lib/slide/slide-model/new-slide-id';
import { type Slide, slideSchema } from '@dockflow/lib/slide/slide-model/part-02';
import type { z } from 'zod';

/** A slide with every model default filled in; callers override what differs. */
export function makeSlide(partial: Partial<z.input<typeof slideSchema>> = {}): Slide {
  return slideSchema.parse({ id: newSlideId(), ...partial });
}
