import type { ExportableTrack } from '@dockflow/plugin-music/functions/music-playlist-tools';
import { normalizeForMatch } from './normalize-for-match';

/** Expand an add selection: explicit tracks + whole album + whole artist. */
export function expandAddSelection(
  library: ExportableTrack[],
  selection: {
    trackIds?: number[] | undefined;
    album?: string | undefined;
    artist?: string | undefined;
  },
): number[] {
  const ids: number[] = [];
  const seen = new Set<number>();
  const push = (id: number) => {
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  };
  for (const id of selection.trackIds ?? []) {
    if (library.some((track) => track.id === id)) push(id);
  }
  if (selection.album) {
    const album = normalizeForMatch(selection.album);
    const artist = selection.artist ? normalizeForMatch(selection.artist) : null;
    for (const track of library) {
      if (normalizeForMatch(track.album) !== album) continue;
      if (artist && normalizeForMatch(track.artist) !== artist) continue;
      push(track.id);
    }
  } else if (selection.artist) {
    const artist = normalizeForMatch(selection.artist);
    for (const track of library) {
      if (normalizeForMatch(track.artist) === artist) push(track.id);
    }
  }
  return ids;
}
