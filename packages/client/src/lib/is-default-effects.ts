import { normalizeEffects } from './normalize-effects';
import { DEFAULT_EFFECTS, type EffectsState } from './video-display';

export function isDefaultEffects(state: EffectsState): boolean {
  return JSON.stringify(normalizeEffects(state)) === JSON.stringify(DEFAULT_EFFECTS);
}
