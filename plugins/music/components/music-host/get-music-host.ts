import { musicHostState } from './music-host-state';
import type { MusicHost } from './music-host-types';

export function getMusicHost(): MusicHost {
  return musicHostState.current;
}
