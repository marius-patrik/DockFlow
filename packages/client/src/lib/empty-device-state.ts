import type { MusicDeviceState } from '@dockflow/plugin-music/functions/music-devices';

export function emptyDeviceState(): MusicDeviceState {
  return {
    trackId: null,
    title: '',
    artist: '',
    album: '',
    artworkUrl: null,
    playing: false,
    positionSec: 0,
    durationSec: 0,
    volume: 1,
    muted: false,
    queueLength: 0,
    queueIndex: -1,
    contextLabel: '',
    outputLabel: '',
    outputLatencyMs: 0,
  };
}
