import {
  evaluateSmartPlaylist,
  parseSmartPlaylistRules,
} from '@dockflow/plugin-music/functions/music-smart-playlist';
import { enrichedLibraryTracks } from './enriched-library-tracks';

/** Resolve a playlist row to its current track ids; smart playlists
 *  evaluate their rules live so they always reflect the library. */
export async function resolvedPlaylistTrackIds(
  userId: string,
  playlist: { kind: string; rules: unknown; trackIds: unknown },
  enriched?: Awaited<ReturnType<typeof enrichedLibraryTracks>>,
): Promise<number[]> {
  if (playlist.kind !== 'smart') {
    return Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
  }
  const rules = parseSmartPlaylistRules(playlist.rules);
  if (!rules) return [];
  const tracks = enriched ?? (await enrichedLibraryTracks(userId));
  return evaluateSmartPlaylist(tracks, rules).map((track) => track.id);
}
