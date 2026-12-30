import { foldEnrichmentText } from './fold-enrichment-text';
import { libraryAlbums } from './library-albums';
import type { ArtistLibrarySummary, EnrichmentPlay, EnrichmentTrack } from './music-enrichment';

export function artistLibrarySummary(
  tracks: EnrichmentTrack[],
  plays: EnrichmentPlay[],
  artistName: string,
): ArtistLibrarySummary {
  const folded = foldEnrichmentText(artistName);
  const own = tracks.filter(
    (track) =>
      foldEnrichmentText(track.albumArtist || track.artist) === folded ||
      foldEnrichmentText(track.artist) === folded,
  );
  const albums = libraryAlbums(own);
  const years = own.map((track) => track.year).filter((year): year is number => year !== null);
  return {
    artist: artistName,
    trackCount: own.length,
    albumCount: albums.length,
    albums,
    genres: [...new Set(own.map((track) => track.genre).filter(Boolean))].slice(0, 8),
    years: {
      from: years.length ? Math.min(...years) : null,
      to: years.length ? Math.max(...years) : null,
    },
    artworkUrl: own.find((track) => track.artworkUrl)?.artworkUrl ?? null,
    plays: plays.filter((play) => foldEnrichmentText(play.artist) === folded).length,
  };
}
