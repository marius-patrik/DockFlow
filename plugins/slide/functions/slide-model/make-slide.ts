import type { z } from 'zod';
import { newSlideId } from './new-slide-id';
import { type Slide, slideSchema } from './part-02';

/** A slide with every model default filled in; callers override what differs. */
export function makeSlide(partial: Partial<z.input<typeof slideSchema>> = {}): Slide {
  return slideSchema.parse({ id: newSlideId(), ...partial });
}
