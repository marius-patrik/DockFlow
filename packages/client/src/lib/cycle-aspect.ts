import { ASPECT_PRESETS, type DisplayState } from './video-display';

export function cycleAspect(state: DisplayState): DisplayState {
  const index = ASPECT_PRESETS.indexOf(state.aspect);
  const next = ASPECT_PRESETS[(index + 1) % ASPECT_PRESETS.length] ?? 'default';
  return { ...state, aspect: next };
}
