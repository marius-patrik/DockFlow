import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/normalize-extended-metadata';
import { foldLibraryText } from './fold-library-text';
import { groupAlbums } from './group-albums';
import type { AlbumPage, BrowsingTrack } from './music-browsing-depth';
import { albumArtistOf } from './music-browsing-depth-album-artist-of';
import { totalDuration } from './music-browsing-depth-total-duration';
import { unique } from './music-browsing-depth-unique';

export function albumPage(tracks: BrowsingTrack[], album: string, artist = ''): AlbumPage | null {
  const foldedAlbum = foldLibraryText(album);
  const foldedArtist = foldLibraryText(artist);
  const mine = tracks
    .filter(
      (track) =>
        foldLibraryText(track.album) === foldedAlbum &&
        (!foldedArtist || foldLibraryText(albumArtistOf(track)) === foldedArtist),
    )
    .sort(
      (a, b) =>
        (a.discNo ?? 1) - (b.discNo ?? 1) ||
        (a.trackNo ?? 999) - (b.trackNo ?? 999) ||
        foldLibraryText(a.title).localeCompare(foldLibraryText(b.title)),
    );
  if (!mine.length) return null;
  const pageArtist = albumArtistOf(mine[0] as BrowsingTrack);
  const discs = new Map<number, BrowsingTrack[]>();
  for (const track of mine) {
    const disc = track.discNo ?? 1;
    discs.set(disc, [...(discs.get(disc) ?? []), track]);
  }
  const extended = mine.map((track) => normalizeExtendedMetadata(track.extendedMetadata));
  return {
    album: (mine[0] as BrowsingTrack).album,
    artist: pageArtist,
    artworkUrl: mine.find((t) => t.artworkUrl)?.artworkUrl ?? null,
    discs: [...discs.entries()]
      .sort(([a], [b]) => a - b)
      .map(([discNo, discTracks]) => ({ discNo, tracks: discTracks })),
    trackCount: mine.length,
    totalDurationMs: totalDuration(mine),
    credits: {
      composers: unique(mine.map((t) => t.composer?.trim() ?? '')),
      genres: unique(mine.map((t) => t.genre?.trim() ?? '')),
      years: [...new Set(mine.map((t) => t.year ?? 0).filter(Boolean))].sort(),
      formats: unique(mine.map((t) => t.format ?? '')),
      labels: unique(extended.map((e) => e.label)),
      catalogueNumbers: unique(extended.map((e) => e.catalogueNumber)),
    },
    moreByArtist: groupAlbums(
      tracks.filter(
        (track) =>
          foldLibraryText(albumArtistOf(track)) === foldLibraryText(pageArtist) &&
          foldLibraryText(track.album) !== foldedAlbum,
      ),
    ).map((group) => ({
      album: group.album,
      artist: group.artist,
      trackCount: group.tracks.length,
      year: group.tracks.find((t) => t.year)?.year ?? null,
    })),
  };
}
