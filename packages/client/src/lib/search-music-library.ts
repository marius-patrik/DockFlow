import { foldDiscoveryText } from './fold-discovery-text';
import type {
  DiscoveryPlaylist,
  DiscoverySearchOptions,
  DiscoverySearchResult,
  DiscoveryTrack,
} from './music-discovery';
import { isLosslessFormat } from './music-discovery-is-lossless-format';
import { scoreDiscoveryField } from './score-discovery-field';

export function searchMusicLibrary(
  tracks: DiscoveryTrack[],
  playlists: DiscoveryPlaylist[],
  query: string,
  options: DiscoverySearchOptions = {},
): DiscoverySearchResult {
  const tokens = foldDiscoveryText(query).split(' ').filter(Boolean);
  const types = new Set(
    options.types?.length ? options.types : ['track', 'album', 'artist', 'playlist'],
  );
  const limit = Math.max(1, Math.min(100, options.limit ?? 25));
  const filtered = tracks.filter((track) => {
    if (options.genre && foldDiscoveryText(track.genre) !== foldDiscoveryText(options.genre))
      return false;
    if (options.yearFrom != null && (track.year == null || track.year < options.yearFrom))
      return false;
    if (options.yearTo != null && (track.year == null || track.year > options.yearTo)) return false;
    if (options.losslessOnly && !isLosslessFormat(track.format)) return false;
    if (options.source && track.source !== options.source) return false;
    return true;
  });

  const trackHits: DiscoverySearchResult['tracks'] = [];
  if (types.has('track') && tokens.length) {
    for (const track of filtered) {
      const fields: Array<[string, string, number]> = [
        ['title', track.title, 1],
        ['artist', track.artist, 0.9],
        ['album', track.album, 0.85],
        ['albumArtist', track.albumArtist, 0.8],
        ['composer', track.composer, 0.7],
        ['genre', track.genre, 0.6],
      ];
      let best = 0;
      let matchedOn = '';
      for (const [name, value, weight] of fields) {
        const score = scoreDiscoveryField(foldDiscoveryText(value), tokens) * weight;
        if (score > best) {
          best = score;
          matchedOn = name;
        }
      }
      if (best > 0) {
        // Favourites and rated tracks rank above equally-matching peers.
        trackHits.push({
          track,
          score: best + (track.favourite ? 4 : 0) + track.rating,
          matchedOn,
        });
      }
    }
    trackHits.sort((a, b) => b.score - a.score || a.track.title.localeCompare(b.track.title));
  }

  const albums: DiscoverySearchResult['albums'] = [];
  if (types.has('album') && tokens.length) {
    const byAlbum = new Map<string, DiscoveryTrack[]>();
    for (const track of filtered) {
      if (!track.album) continue;
      const key = `${foldDiscoveryText(track.album)}|${foldDiscoveryText(track.albumArtist || track.artist)}`;
      byAlbum.set(key, [...(byAlbum.get(key) ?? []), track]);
    }
    for (const group of byAlbum.values()) {
      const first = group[0]!;
      const score = Math.max(
        scoreDiscoveryField(foldDiscoveryText(first.album), tokens),
        scoreDiscoveryField(foldDiscoveryText(first.albumArtist || first.artist), tokens) * 0.9,
      );
      if (score > 0)
        albums.push({
          album: first.album,
          artist: first.albumArtist || first.artist,
          trackCount: group.length,
          artworkUrl: group.find((track) => track.artworkUrl)?.artworkUrl ?? null,
          score,
        });
    }
    albums.sort((a, b) => b.score - a.score || b.trackCount - a.trackCount);
  }

  const artists: DiscoverySearchResult['artists'] = [];
  if (types.has('artist') && tokens.length) {
    const byArtist = new Map<string, DiscoveryTrack[]>();
    for (const track of filtered) {
      if (!track.artist) continue;
      const key = foldDiscoveryText(track.artist);
      byArtist.set(key, [...(byArtist.get(key) ?? []), track]);
    }
    for (const group of byArtist.values()) {
      const score = scoreDiscoveryField(foldDiscoveryText(group[0]?.artist ?? ''), tokens);
      if (score > 0)
        artists.push({
          artist: group[0]?.artist ?? '',
          trackCount: group.length,
          albumCount: new Set(group.map((track) => foldDiscoveryText(track.album)).filter(Boolean))
            .size,
          score,
        });
    }
    artists.sort((a, b) => b.score - a.score || b.trackCount - a.trackCount);
  }

  const playlistHits: DiscoverySearchResult['playlists'] = [];
  if (types.has('playlist') && tokens.length) {
    for (const playlist of playlists) {
      const score = scoreDiscoveryField(foldDiscoveryText(playlist.name), tokens);
      if (score > 0) playlistHits.push({ playlist, score });
    }
    playlistHits.sort((a, b) => b.score - a.score);
  }

  const years = tracks.map((track) => track.year).filter((year): year is number => year != null);
  return {
    tracks: trackHits.slice(0, limit),
    albums: albums.slice(0, limit),
    artists: artists.slice(0, limit),
    playlists: playlistHits.slice(0, limit),
    facets: {
      genres: [...new Set(tracks.map((track) => track.genre).filter(Boolean))].sort(),
      sources: [...new Set(tracks.map((track) => track.source).filter(Boolean))].sort(),
      years: {
        min: years.length ? Math.min(...years) : null,
        max: years.length ? Math.max(...years) : null,
      },
    },
  };
}
