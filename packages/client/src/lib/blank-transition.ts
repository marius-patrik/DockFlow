import {
  type SlideTransition,
  slideTransitionSchema,
} from '@dockflow/plugin-slide/functions/slide-model';

export const blankTransition = (): SlideTransition => slideTransitionSchema.parse({});
