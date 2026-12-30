import type { TimeDisplayMode } from './video-playback';

export function nextTimeDisplayMode(mode: TimeDisplayMode): TimeDisplayMode {
  return mode === 'elapsed' ? 'remaining' : mode === 'remaining' ? 'total' : 'elapsed';
}
