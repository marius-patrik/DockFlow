import type { MusicDeviceState } from '@dockflow/plugin-music/functions/music-devices';
import { clamp } from './music-devices-clamp';
import { text } from './music-devices-text';

/** Validate/clamp a heartbeat state; junk degrades to the empty state. */
export function normalizeDeviceState(input: unknown): MusicDeviceState {
  const raw = (input ?? {}) as Record<string, unknown>;
  const durationSec = clamp(raw.durationSec, 0, 24 * 3600, 0);
  return {
    trackId:
      typeof raw.trackId === 'number' && Number.isInteger(raw.trackId) && raw.trackId > 0
        ? raw.trackId
        : null,
    title: text(raw.title, 300),
    artist: text(raw.artist, 300),
    album: text(raw.album, 300),
    artworkUrl: typeof raw.artworkUrl === 'string' ? raw.artworkUrl.slice(0, 2048) : null,
    playing: raw.playing === true,
    positionSec: clamp(raw.positionSec, 0, durationSec > 0 ? durationSec : 24 * 3600, 0),
    durationSec,
    volume: clamp(raw.volume, 0, 1, 1),
    muted: raw.muted === true,
    queueLength: Math.floor(clamp(raw.queueLength, 0, 100_000, 0)),
    queueIndex: Math.floor(clamp(raw.queueIndex, -1, 100_000, -1)),
    contextLabel: text(raw.contextLabel, 200),
    outputLabel: text(raw.outputLabel, 200),
    outputLatencyMs: clamp(raw.outputLatencyMs, 0, 2000, 0),
  };
}
