import type { PlaylistEntry } from '@dockflow/plugin-music/functions/music-playlist-io';
import { entry } from './music-playlist-io-entry';
import { itunesLocation } from './music-playlist-io-itunes-location';
import { plistDictValues } from './music-playlist-io-plist-dict-values';

export function itunesTracks(content: string): Map<string, PlaylistEntry> {
  const tracks = new Map<string, PlaylistEntry>();
  const section = content.match(/<key>Tracks<\/key>\s*<dict>([\s\S]*?)<key>Playlists<\/key>/);
  for (const match of (section?.[1] ?? content).matchAll(
    /<key>(\d+)<\/key>\s*<dict>([\s\S]*?)<\/dict>/g,
  )) {
    const values = plistDictValues(match[2] ?? '');
    if (!values.get('Name') && !values.get('Location')) continue;
    const totalTime = Number.parseFloat(values.get('Total Time') ?? '');
    tracks.set(
      match[1] ?? '',
      entry({
        title: values.get('Name') ?? '',
        artist: values.get('Artist') ?? values.get('Album Artist') ?? '',
        album: values.get('Album') ?? '',
        durationMs: Number.isFinite(totalTime) && totalTime > 0 ? totalTime : null,
        location: itunesLocation(values.get('Location')),
      }),
    );
  }
  return tracks;
}
