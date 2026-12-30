import type { MusicTransferPayload } from '@dockflow/plugin-music/functions/music-devices';
import { clamp } from './music-devices-clamp';
import { text } from './music-devices-text';

export function normalizeTransferPayload(input: unknown): MusicTransferPayload | null {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > 5000) return null;
  const items = raw.items.map((entry) => {
    const item = (entry ?? {}) as Record<string, unknown>;
    return {
      trackId:
        typeof item.trackId === 'number' && Number.isInteger(item.trackId) && item.trackId > 0
          ? item.trackId
          : null,
      title: text(item.title, 300),
      artist: text(item.artist, 300),
      artworkUrl: typeof item.artworkUrl === 'string' ? item.artworkUrl.slice(0, 2048) : null,
      url: typeof item.url === 'string' ? item.url.slice(0, 4096) : null,
      durationMs:
        typeof item.durationMs === 'number' && Number.isFinite(item.durationMs)
          ? Math.max(0, item.durationMs)
          : null,
    };
  });
  if (items.some((item) => !item.title)) return null;
  return {
    items,
    currentIndex: Math.floor(clamp(raw.currentIndex, 0, items.length - 1, 0)),
    contextLabel: text(raw.contextLabel, 200),
    shuffle: raw.shuffle === true,
    repeat: raw.repeat === 'all' || raw.repeat === 'one' ? raw.repeat : 'off',
    positionSec: clamp(raw.positionSec, 0, 24 * 3600, 0),
    playing: raw.playing !== false,
    volume: clamp(raw.volume, 0, 1, 1),
  };
}
