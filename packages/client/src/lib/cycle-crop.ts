import { CROP_PRESETS, type DisplayState } from './video-display';

export function cycleCrop(state: DisplayState): DisplayState {
  const index = CROP_PRESETS.indexOf(state.crop);
  const next = CROP_PRESETS[(index + 1) % CROP_PRESETS.length] ?? 'none';
  return { ...state, crop: next, cropRect: null };
}
