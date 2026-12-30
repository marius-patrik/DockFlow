import { foldLibraryText } from './fold-library-text';
import { groupAlbums } from './group-albums';
import type { BrowsingTrack, GenrePage } from './music-browsing-depth';
import { albumArtistOf } from './music-browsing-depth-album-artist-of';
import { topTracks } from './music-browsing-depth-top-tracks';
import { unique } from './music-browsing-depth-unique';

export function genrePage(tracks: BrowsingTrack[], genre: string): GenrePage | null {
  const mine = tracks.filter(
    (t) => foldLibraryText(t.genre?.trim() ?? '') === foldLibraryText(genre),
  );
  if (!mine.length) return null;
  return {
    genre: (mine[0] as BrowsingTrack).genre?.trim() || genre,
    trackCount: mine.length,
    albums: groupAlbums(mine).map((g) => ({
      album: g.album,
      artist: g.artist,
      trackCount: g.tracks.length,
    })),
    artists: unique(mine.map(albumArtistOf)),
    radioSeeds: topTracks(mine, 25),
  };
}
