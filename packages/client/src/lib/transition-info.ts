import type { TransitionKind } from '@dockflow/plugin-slide/functions/slide-model';
import { TRANSITION_CATALOGUE, type TransitionInfo } from './slide-transitions';

export const transitionInfo = (kind: TransitionKind): TransitionInfo =>
  (TRANSITION_CATALOGUE.find((t) => t.kind === kind) ?? TRANSITION_CATALOGUE[0])!;
