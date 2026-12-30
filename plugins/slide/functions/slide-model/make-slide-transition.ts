import type { z } from 'zod';
import { slideTransitionSchema } from './part-01';

/** A transition with every model default filled in; callers override what differs. */
export function makeSlideTransition(
  partial: Partial<z.input<typeof slideTransitionSchema>> = {},
): z.infer<typeof slideTransitionSchema> {
  return slideTransitionSchema.parse(partial);
}
