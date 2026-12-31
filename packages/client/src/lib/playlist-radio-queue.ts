import type { ExportableTrack } from '@dockflow/plugin-music/functions/music-playlist-tools';
import { enhanceSuggestions } from './enhance-suggestions';

/**
 * Playlist radio: deterministic endless-similar queue — seed tracks
 * interleaved with enhance suggestions so playback continues past the
 * playlist into similar library tracks.
 */
export function playlistRadioQueue(
  library: Array<ExportableTrack & { favourite?: boolean }>,
  seedTrackIds: number[],
  limit = 100,
): number[] {
  const suggestions = enhanceSuggestions(library, seedTrackIds, limit).map((s) => s.trackId);
  const queue: number[] = [];
  const seen = new Set<number>();
  const push = (id: number) => {
    if (!seen.has(id) && queue.length < limit) {
      seen.add(id);
      queue.push(id);
    }
  };
  seedTrackIds.forEach(push);
  suggestions.forEach(push);
  return queue;
}
