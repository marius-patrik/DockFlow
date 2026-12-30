import { TRANSITION_SOUNDS, type TransitionSound } from './slide-transitions';

export const transitionSound = (id: string): TransitionSound | undefined =>
  TRANSITION_SOUNDS.find((s) => s.id === id);
