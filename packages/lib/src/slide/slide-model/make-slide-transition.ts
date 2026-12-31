import { slideTransitionSchema } from '@dockflow/lib/slide/slide-model/part-01';
import type { z } from 'zod';

/** A transition with every model default filled in; callers override what differs. */
export function makeSlideTransition(
  partial: Partial<z.input<typeof slideTransitionSchema>> = {},
): z.infer<typeof slideTransitionSchema> {
  return slideTransitionSchema.parse(partial);
}
