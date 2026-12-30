import type { PlaylistEntry } from '@dockflow/plugin-music/functions/music-playlist-io';
import { entry } from './music-playlist-io-entry';
import { splitArtistTitle } from './music-playlist-io-split-artist-title';

export function jsonEntry(value: unknown): PlaylistEntry | null {
  if (typeof value === 'string') {
    const { artist, title } = splitArtistTitle(value);
    return title ? entry({ artist, title }) : null;
  }
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const track =
    raw.track && typeof raw.track === 'object' ? (raw.track as Record<string, unknown>) : raw;
  const text = (...keys: string[]) => {
    for (const key of keys) {
      const found = track[key];
      if (typeof found === 'string' && found.trim()) return found.trim();
      if (Array.isArray(found) && found.length > 0) {
        const first = found[0] as Record<string, unknown> | string;
        if (typeof first === 'string') return first;
        if (first && typeof first.name === 'string') return first.name;
      }
      if (found && typeof found === 'object') {
        const name = (found as Record<string, unknown>).name;
        if (typeof name === 'string' && name.trim()) return name.trim();
      }
    }
    return '';
  };
  const durationRaw = track.durationMs ?? track.duration_ms ?? track.trackDurationMs;
  const durationSec = track.durationSec ?? track.duration;
  const externalIds = track.external_ids as Record<string, unknown> | undefined;
  const title = text('title', 'name', 'trackName', 'track_name', 'song');
  if (!title) return null;
  return entry({
    title,
    artist: text('artist', 'artistName', 'artist_name', 'artists', 'creator'),
    album: text('album', 'albumName', 'album_name'),
    isrc: text('isrc') || (typeof externalIds?.isrc === 'string' ? externalIds.isrc : null),
    location: text('location', 'path', 'file') || null,
    durationMs:
      typeof durationRaw === 'number'
        ? durationRaw
        : typeof durationSec === 'number'
          ? durationSec * 1000
          : null,
  });
}
