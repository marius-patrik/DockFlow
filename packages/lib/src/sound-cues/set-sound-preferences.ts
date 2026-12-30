import { soundGateState } from './sound-gate-state';
import type { SoundPreferences } from './sound-preferences';

export function setSoundPreferences(preferences: SoundPreferences): void {
  soundGateState.current = preferences;
}
