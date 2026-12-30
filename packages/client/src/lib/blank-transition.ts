import { type SlideTransition, slideTransitionSchema } from './slide-model';

export const blankTransition = (): SlideTransition => slideTransitionSchema.parse({});
