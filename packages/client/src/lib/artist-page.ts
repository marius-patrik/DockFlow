import { splitArtists } from '@dockflow/plugin-music/functions/music-metadata-depth/split-artists';
import { foldLibraryText } from './fold-library-text';
import { groupAlbums } from './group-albums';
import type { ArtistPage, BrowsingTrack } from './music-browsing-depth';
import { albumArtistOf } from './music-browsing-depth-album-artist-of';
import { topTracks } from './music-browsing-depth-top-tracks';
import { totalDuration } from './music-browsing-depth-total-duration';
import { unique } from './music-browsing-depth-unique';

export function artistPage(tracks: BrowsingTrack[], artist: string): ArtistPage | null {
  const folded = foldLibraryText(artist);
  const own = tracks.filter((track) => foldLibraryText(albumArtistOf(track)) === folded);
  const appearsOn = tracks.filter(
    (track) =>
      foldLibraryText(albumArtistOf(track)) !== folded &&
      splitArtists(track.artist).some((name) => foldLibraryText(name) === folded),
  );
  if (!own.length && !appearsOn.length) return null;
  const albums: ArtistPage['albums'] = [];
  const singlesAndEps: ArtistPage['singlesAndEps'] = [];
  for (const group of groupAlbums(own)) {
    const entry = {
      album: group.album,
      trackCount: group.tracks.length,
      year: group.tracks.find((t) => t.year)?.year ?? null,
    };
    if (group.tracks.length <= 3 || totalDuration(group.tracks) <= 30 * 60_000) {
      singlesAndEps.push(entry);
    } else {
      albums.push(entry);
    }
  }
  const genres = unique(own.map((t) => t.genre?.trim() ?? ''));
  const genreSet = new Set(genres.map(foldLibraryText));
  const similar = new Map<string, Set<string>>();
  for (const track of tracks) {
    const name = albumArtistOf(track);
    if (foldLibraryText(name) === folded) continue;
    const genre = track.genre?.trim() ?? '';
    if (!genre || !genreSet.has(foldLibraryText(genre))) continue;
    const set = similar.get(name) ?? new Set<string>();
    set.add(genre);
    similar.set(name, set);
  }
  return {
    artist: own[0] ? albumArtistOf(own[0]) : artist,
    trackCount: own.length,
    totalDurationMs: totalDuration(own),
    topTracks: topTracks(own),
    albums,
    singlesAndEps,
    appearsOn,
    genres,
    similarArtists: [...similar.entries()]
      .map(([name, shared]) => ({ name, sharedGenres: [...shared].sort() }))
      .sort((a, b) => b.sharedGenres.length - a.sharedGenres.length || a.name.localeCompare(b.name))
      .slice(0, 10),
  };
}
