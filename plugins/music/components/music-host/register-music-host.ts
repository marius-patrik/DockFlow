import { musicHostState } from './music-host-state';
import type { MusicHost } from './music-host-types';

/** Shell registers the real music host before the panel/surfaces load. */
export function registerMusicHost(host: MusicHost): void {
  musicHostState.current = host;
}
