import {
  MAX_ENTRIES,
  MAX_PLAYLISTS,
  type ParsedPlaylist,
  type PlaylistEntry,
} from '@dockflow/plugin-music/functions/music-playlist-io';
import { decodeXml } from './music-playlist-io-decode-xml';

export function itunesPlaylists(
  content: string,
  tracks: Map<string, PlaylistEntry>,
): ParsedPlaylist[] {
  const playlists: ParsedPlaylist[] = [];
  const at = content.indexOf('<key>Playlists</key>');
  if (at < 0) return playlists;
  // Split top-level playlist dicts by their Name key; nested item dicts
  // only carry Track ID, so a flat scan in document order is enough.
  for (const chunk of content.slice(at).split(/(?=<dict>\s*<key>Name<\/key>)/)) {
    const name = chunk.match(/<key>Name<\/key>\s*<string>([^<]*)<\/string>/);
    if (!name) continue;
    const playlistName = decodeXml(name[1] ?? '');
    if (/^(Library|Music|Downloaded|Purchased)$/i.test(playlistName)) continue;
    const entries: PlaylistEntry[] = [];
    for (const item of chunk.matchAll(/<key>Track ID<\/key>\s*<integer>(\d+)<\/integer>/g)) {
      const found = tracks.get(item[1] ?? '');
      if (found) entries.push(found);
      if (entries.length >= MAX_ENTRIES) break;
    }
    if (entries.length > 0) playlists.push({ name: playlistName, entries });
    if (playlists.length >= MAX_PLAYLISTS) break;
  }
  return playlists;
}
