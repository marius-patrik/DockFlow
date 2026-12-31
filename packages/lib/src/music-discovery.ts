/**
 * Music slice 15: global search + discovery (.agents/plans/music-app.md).
 * Pure logic over the owned library + play history: typo-tolerant ranked
 * search across tracks/albums/artists/playlists, browse-home sections
 * (quick picks, jump back in, made for you, new in library), a local
 * recommendation engine with explanations, similar-artist exploration
 * and audio-feature neighbours from slice-11 analysis. No network, no
 * external service: everything derives from the account's own data.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface DiscoveryTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  composer: string;
  genre: string;
  year: number | null;
  format: string | null;
  source: string;
  residency: string;
  favourite: boolean;
  rating: number;
  bpm: number | null;
  musicalKey: string;
  energy: number | null;
  danceability: number | null;
  valence: number | null;
  loudnessLufs: number | null;
  artworkUrl: string | null;
  durationMs: number | null;
  createdAtMs: number;
}

export interface DiscoveryPlaylist {
  id: number;
  name: string;
  kind: string;
  trackIds: number[];
}

export interface DiscoveryPlay {
  trackId: number | null;
  title: string;
  artist: string;
  playedAtMs: number;
}

export function foldDiscoveryText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const rows = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = rows[0]!;
    rows[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const next = rows[i] ?? 0;
      rows[i] = Math.min(
        (rows[i] ?? 0) + 1,
        (rows[i - 1] ?? 0) + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = next;
    }
  }
  return rows[a.length] ?? 0;
}

/** Score one folded field against folded query tokens; 0 = no match. */
export function scoreDiscoveryField(field: string, tokens: string[]): number {
  if (!field || !tokens.length) return 0;
  const words = field.split(' ');
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    if (field === token) best = 100;
    else if (words.includes(token)) best = 80;
    else if (words.some((word) => word.startsWith(token))) best = 60;
    else if (field.includes(token)) best = 45;
    else if (token.length >= 4) {
      // Typo tolerance: one edit for short tokens, two for long ones.
      const allowed = token.length >= 7 ? 2 : 1;
      for (const word of words) {
        const distance = editDistance(token, word);
        if (distance <= allowed) best = Math.max(best, 40 - distance * 8);
      }
    }
    if (!best) return 0;
    total += best;
  }
  return total / tokens.length;
}

export const LOSSLESS = new Set(['flac', 'alac', 'wav', 'aiff', 'ape', 'wv', 'dsf', 'dff']);

export function isLosslessFormat(format: string | null): boolean {
  return format != null && LOSSLESS.has(format.toLowerCase().replace(/^\./, ''));
}

export interface DiscoverySearchOptions {
  types?: Array<'track' | 'album' | 'artist' | 'playlist'> | undefined;
  genre?: string | undefined;
  yearFrom?: number | null | undefined;
  yearTo?: number | null | undefined;
  losslessOnly?: boolean | undefined;
  source?: string | undefined;
  limit?: number | undefined;
}

export interface DiscoverySearchResult {
  tracks: Array<{ track: DiscoveryTrack; score: number; matchedOn: string }>;
  albums: Array<{
    album: string;
    artist: string;
    trackCount: number;
    artworkUrl: string | null;
    score: number;
  }>;
  artists: Array<{ artist: string; trackCount: number; albumCount: number; score: number }>;
  playlists: Array<{ playlist: DiscoveryPlaylist; score: number }>;
  facets: {
    genres: string[];
    sources: string[];
    years: { min: number | null; max: number | null };
  };
}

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

export interface TasteProfile {
  artistPlays: Map<string, number>;
  genrePlays: Map<string, number>;
  albumPlays: Map<string, number>;
  playCounts: Map<number, number>;
  lastPlayedMs: Map<number, number>;
  featureCentroid: { bpm: number; energy: number; danceability: number; valence: number } | null;
  topArtists: Array<{ artist: string; plays: number }>;
}

export function buildTasteProfile(tracks: DiscoveryTrack[], plays: DiscoveryPlay[]): TasteProfile {
  const byId = new Map(tracks.map((track) => [track.id, track]));
  const artistPlays = new Map<string, number>();
  const genrePlays = new Map<string, number>();
  const albumPlays = new Map<string, number>();
  const playCounts = new Map<number, number>();
  const lastPlayedMs = new Map<number, number>();
  const featureSums = { bpm: 0, energy: 0, danceability: 0, valence: 0 };
  const featureCounts = { bpm: 0, energy: 0, danceability: 0, valence: 0 };
  for (const play of plays) {
    const track = play.trackId != null ? byId.get(play.trackId) : undefined;
    const artist = track?.artist || play.artist;
    if (artist)
      artistPlays.set(
        foldDiscoveryText(artist),
        (artistPlays.get(foldDiscoveryText(artist)) ?? 0) + 1,
      );
    if (!track) continue;
    if (track.genre)
      genrePlays.set(
        foldDiscoveryText(track.genre),
        (genrePlays.get(foldDiscoveryText(track.genre)) ?? 0) + 1,
      );
    if (track.album)
      albumPlays.set(
        foldDiscoveryText(track.album),
        (albumPlays.get(foldDiscoveryText(track.album)) ?? 0) + 1,
      );
    playCounts.set(track.id, (playCounts.get(track.id) ?? 0) + 1);
    lastPlayedMs.set(track.id, Math.max(lastPlayedMs.get(track.id) ?? 0, play.playedAtMs));
    for (const key of ['bpm', 'energy', 'danceability', 'valence'] as const) {
      const value = track[key];
      if (value != null) {
        featureSums[key] += value;
        featureCounts[key] += 1;
      }
    }
  }
  const centroid =
    featureCounts.energy > 0
      ? {
          bpm: featureCounts.bpm ? featureSums.bpm / featureCounts.bpm : 0,
          energy: featureSums.energy / featureCounts.energy,
          danceability: featureCounts.danceability
            ? featureSums.danceability / featureCounts.danceability
            : 0,
          valence: featureCounts.valence ? featureSums.valence / featureCounts.valence : 0,
        }
      : null;
  const displayArtist = new Map<string, string>();
  for (const track of tracks)
    if (track.artist) displayArtist.set(foldDiscoveryText(track.artist), track.artist);
  return {
    artistPlays,
    genrePlays,
    albumPlays,
    playCounts,
    lastPlayedMs,
    featureCentroid: centroid,
    topArtists: [...artistPlays.entries()]
      .map(([key, playsCount]) => ({ artist: displayArtist.get(key) ?? key, plays: playsCount }))
      .sort((a, b) => b.plays - a.plays),
  };
}

export interface Recommendation {
  track: DiscoveryTrack;
  score: number;
  reasons: string[];
}

/** Local recommendation engine: affinity + audio-feature fit, explained. */
export function recommendTracks(
  tracks: DiscoveryTrack[],
  plays: DiscoveryPlay[],
  options: {
    limit?: number | undefined;
    nowMs?: number | undefined;
    excludeTrackIds?: number[] | undefined;
  } = {},
): Recommendation[] {
  const taste = buildTasteProfile(tracks, plays);
  const nowMs = options.nowMs ?? Date.now();
  const excluded = new Set(options.excludeTrackIds ?? []);
  const maxArtist = Math.max(1, ...taste.artistPlays.values());
  const maxGenre = Math.max(1, ...taste.genrePlays.values());
  const results: Recommendation[] = [];
  for (const track of tracks) {
    if (excluded.has(track.id)) continue;
    let score = 0;
    const reasons: string[] = [];
    const artistPlays = taste.artistPlays.get(foldDiscoveryText(track.artist)) ?? 0;
    if (artistPlays > 0) {
      score += 34 * (artistPlays / maxArtist);
      reasons.push(`artist:${track.artist}`);
    }
    const genrePlays = taste.genrePlays.get(foldDiscoveryText(track.genre)) ?? 0;
    if (track.genre && genrePlays > 0) {
      score += 20 * (genrePlays / maxGenre);
      reasons.push(`genre:${track.genre}`);
    }
    if (taste.featureCentroid && track.energy != null) {
      const c = taste.featureCentroid;
      const distance =
        Math.abs(track.energy - c.energy) +
        Math.abs((track.danceability ?? c.danceability) - c.danceability) +
        Math.abs((track.valence ?? c.valence) - c.valence) +
        (track.bpm && c.bpm ? Math.min(1, Math.abs(track.bpm - c.bpm) / 80) : 0);
      const fit = Math.max(0, 1 - distance / 2.5);
      score += 22 * fit;
      if (fit > 0.7) reasons.push('audio-features');
    }
    if (track.favourite) {
      score += 10;
      reasons.push('favourite');
    }
    if (track.rating > 0) {
      score += track.rating * 2;
      if (track.rating >= 4) reasons.push('highly-rated');
    }
    const playCount = taste.playCounts.get(track.id) ?? 0;
    if (playCount === 0 && plays.length > 0) {
      score += 18;
      reasons.push('unplayed');
    }
    // Recently played tracks are penalised so "made for you" rotates.
    const lastPlayed = taste.lastPlayedMs.get(track.id);
    if (lastPlayed != null) {
      const ageDays = Math.max(0, (nowMs - lastPlayed) / 86_400_000);
      score -= 30 * Math.exp(-ageDays / 3);
      score -= Math.min(18, playCount * 4);
    }
    // New additions get a small surfacing boost for two weeks.
    const addedAgeDays = Math.max(0, (nowMs - track.createdAtMs) / 86_400_000);
    if (addedAgeDays < 14) score += 6 * (1 - addedAgeDays / 14);
    if (score > 0) results.push({ track, score: Math.round(score * 10) / 10, reasons });
  }
  results.sort((a, b) => b.score - a.score || a.track.title.localeCompare(b.track.title));
  return results.slice(0, Math.max(1, Math.min(100, options.limit ?? 20)));
}

export interface HomeSections {
  quickPicks: DiscoveryTrack[];
  jumpBackIn: DiscoveryTrack[];
  madeForYou: Recommendation[];
  becauseYouListened: Array<{ artist: string; tracks: Recommendation[] }>;
  newInLibrary: DiscoveryTrack[];
}

export function buildHomeSections(
  tracks: DiscoveryTrack[],
  plays: DiscoveryPlay[],
  options: { nowMs?: number | undefined; sectionSize?: number | undefined } = {},
): HomeSections {
  const size = Math.max(1, Math.min(50, options.sectionSize ?? 12));
  const taste = buildTasteProfile(tracks, plays);
  const byId = new Map(tracks.map((track) => [track.id, track]));

  const jumpBackIn: DiscoveryTrack[] = [];
  const seen = new Set<number>();
  for (const play of [...plays].sort((a, b) => b.playedAtMs - a.playedAtMs)) {
    if (play.trackId == null || seen.has(play.trackId)) continue;
    const track = byId.get(play.trackId);
    if (!track) continue;
    seen.add(play.trackId);
    jumpBackIn.push(track);
    if (jumpBackIn.length >= size) break;
  }

  const quickPicks = [...tracks]
    .map((track) => ({
      track,
      score:
        (taste.playCounts.get(track.id) ?? 0) * 3 + (track.favourite ? 8 : 0) + track.rating * 2,
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, size)
    .map((entry) => entry.track);

  const madeForYou = recommendTracks(tracks, plays, { limit: size, nowMs: options.nowMs });

  const allRecommendations = recommendTracks(tracks, plays, { limit: 50, nowMs: options.nowMs });
  const becauseYouListened = taste.topArtists
    .slice(0, 3)
    .map(({ artist }) => ({
      artist,
      tracks: allRecommendations
        .filter(
          (rec) =>
            foldDiscoveryText(rec.track.artist) !== foldDiscoveryText(artist) &&
            rec.reasons.some(
              (reason) => reason.startsWith('genre:') || reason === 'audio-features',
            ),
        )
        .slice(0, 6),
    }))
    .filter((row) => row.tracks.length > 0);

  const newInLibrary = [...tracks].sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, size);

  return { quickPicks, jumpBackIn, madeForYou, becauseYouListened, newInLibrary };
}

/** Similar artists from shared genre + audio-feature centroid distance. */
export function similarArtists(
  tracks: DiscoveryTrack[],
  artist: string,
  limit = 10,
): Array<{ artist: string; score: number; trackCount: number; sharedGenres: string[] }> {
  const targetKey = foldDiscoveryText(artist);
  const byArtist = new Map<string, DiscoveryTrack[]>();
  for (const track of tracks) {
    if (!track.artist) continue;
    const key = foldDiscoveryText(track.artist);
    byArtist.set(key, [...(byArtist.get(key) ?? []), track]);
  }
  const target = byArtist.get(targetKey);
  if (!target) return [];
  const profile = (group: DiscoveryTrack[]) => {
    const genres = new Map<string, number>();
    for (const track of group)
      if (track.genre)
        genres.set(
          foldDiscoveryText(track.genre),
          (genres.get(foldDiscoveryText(track.genre)) ?? 0) + 1,
        );
    const mean = (pick: (track: DiscoveryTrack) => number | null) => {
      const values = group.map(pick).filter((value): value is number => value != null);
      return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    };
    return {
      genres,
      bpm: mean((track) => track.bpm),
      energy: mean((track) => track.energy),
      valence: mean((track) => track.valence),
    };
  };
  const targetProfile = profile(target);
  const results = [];
  for (const [key, group] of byArtist) {
    if (key === targetKey) continue;
    const candidate = profile(group);
    const sharedGenres: string[] = [];
    let genreScore = 0;
    for (const [genre, count] of candidate.genres) {
      if (targetProfile.genres.has(genre)) {
        genreScore += Math.min(count, targetProfile.genres.get(genre) ?? 0);
        sharedGenres.push(
          group.find((track) => foldDiscoveryText(track.genre) === genre)?.genre ?? genre,
        );
      }
    }
    let featureFit = 0;
    let featureCount = 0;
    for (const key2 of ['energy', 'valence'] as const) {
      if (targetProfile[key2] != null && candidate[key2] != null) {
        featureFit += 1 - Math.abs((targetProfile[key2] as number) - (candidate[key2] as number));
        featureCount += 1;
      }
    }
    if (targetProfile.bpm != null && candidate.bpm != null) {
      featureFit += Math.max(0, 1 - Math.abs(targetProfile.bpm - candidate.bpm) / 80);
      featureCount += 1;
    }
    const score = genreScore * 10 + (featureCount ? (featureFit / featureCount) * 30 : 0);
    if (score > 0)
      results.push({
        artist: group[0]?.artist ?? '',
        score: Math.round(score * 10) / 10,
        trackCount: group.length,
        sharedGenres,
      });
  }
  results.sort((a, b) => b.score - a.score || b.trackCount - a.trackCount);
  return results.slice(0, Math.max(1, Math.min(50, limit)));
}

export function artistTopTracks(
  tracks: DiscoveryTrack[],
  plays: DiscoveryPlay[],
  artist: string,
  limit = 10,
): Array<{ track: DiscoveryTrack; plays: number }> {
  const taste = buildTasteProfile(tracks, plays);
  return tracks
    .filter((track) => foldDiscoveryText(track.artist) === foldDiscoveryText(artist))
    .map((track) => ({ track, plays: taste.playCounts.get(track.id) ?? 0 }))
    .sort(
      (a, b) =>
        b.plays - a.plays ||
        Number(b.track.favourite) - Number(a.track.favourite) ||
        b.track.rating - a.track.rating ||
        a.track.title.localeCompare(b.track.title),
    )
    .slice(0, Math.max(1, Math.min(50, limit)));
}

/** Audio-feature neighbours of a seed track (tempo/energy/key similarity). */
export function audioFeatureNeighbours(
  tracks: DiscoveryTrack[],
  seedTrackId: number,
  limit = 12,
): Array<{ track: DiscoveryTrack; score: number }> {
  const seed = tracks.find((track) => track.id === seedTrackId);
  if (!seed) return [];
  const results = [];
  for (const track of tracks) {
    if (track.id === seed.id) continue;
    let score = 0;
    let parts = 0;
    if (seed.energy != null && track.energy != null) {
      score += 30 * (1 - Math.abs(seed.energy - track.energy));
      parts += 1;
    }
    if (seed.danceability != null && track.danceability != null) {
      score += 20 * (1 - Math.abs(seed.danceability - track.danceability));
      parts += 1;
    }
    if (seed.valence != null && track.valence != null) {
      score += 20 * (1 - Math.abs(seed.valence - track.valence));
      parts += 1;
    }
    if (seed.bpm && track.bpm) {
      const folded = Math.min(
        Math.abs(seed.bpm - track.bpm),
        Math.abs(seed.bpm - track.bpm * 2),
        Math.abs(seed.bpm * 2 - track.bpm),
      );
      score += 20 * Math.max(0, 1 - folded / 40);
      parts += 1;
    }
    if (seed.musicalKey && track.musicalKey && seed.musicalKey === track.musicalKey) {
      score += 10;
      parts += 1;
    }
    if (parts > 0 && score > 0) results.push({ track, score: Math.round(score * 10) / 10 });
  }
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, Math.max(1, Math.min(50, limit)));
}

/** Recent-search list maintenance (client-persisted, deduped, capped). */
export function pushRecentSearch(history: string[], query: string, cap = 12): string[] {
  const trimmed = query.trim();
  if (!trimmed) return history.slice(0, cap);
  const key = foldDiscoveryText(trimmed);
  return [trimmed, ...history.filter((entry) => foldDiscoveryText(entry) !== key)].slice(0, cap);
}

export function parseRecentSearches(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string').slice(0, 12);
  } catch (error) {
    ignoreCaughtError(
      'parse recent searches',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}
