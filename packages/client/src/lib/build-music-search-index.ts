import type { MusicSearchIndex, SearchableTrack } from './music-performance';
import { addTokens } from './music-performance-add-tokens';

export function buildMusicSearchIndex(tracks: SearchableTrack[]): MusicSearchIndex {
  const index: MusicSearchIndex = {
    tracks,
    titleTokens: new Map(),
    artistTokens: new Map(),
    otherTokens: new Map(),
    sorted: { title: [], artist: [], other: [] },
  };
  tracks.forEach((track, position) => {
    addTokens(index.titleTokens, track.title, position);
    addTokens(index.artistTokens, track.artist, position);
    addTokens(index.otherTokens, `${track.album ?? ''} ${track.genre ?? ''}`, position);
  });
  index.sorted = {
    title: [...index.titleTokens.keys()].sort(),
    artist: [...index.artistTokens.keys()].sort(),
    other: [...index.otherTokens.keys()].sort(),
  };
  return index;
}
