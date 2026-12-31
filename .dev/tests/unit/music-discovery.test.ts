import { describe, expect, test } from 'bun:test';
import { artistTopTracks } from '../../../packages/client/src/lib/artist-top-tracks';
import { audioFeatureNeighbours } from '../../../packages/client/src/lib/audio-feature-neighbours';
import { buildHomeSections } from '../../../packages/client/src/lib/build-home-sections';
import type { DiscoveryTrack } from '../../../packages/client/src/lib/music-discovery';
import { parseRecentSearches } from '../../../packages/client/src/lib/parse-recent-searches';
import { pushRecentSearch } from '../../../packages/client/src/lib/push-recent-search';
import { recommendTracks } from '../../../packages/client/src/lib/recommend-tracks';
import { searchMusicLibrary } from '../../../packages/client/src/lib/search-music-library';
import { similarArtists } from '../../../packages/client/src/lib/similar-artists';

const NOW = Date.UTC(2026, 11, 27);
function track(partial: Partial<DiscoveryTrack> & { id: number }): DiscoveryTrack {
  return {
    title: `Track ${partial.id}`,
    artist: 'Artist',
    album: 'Album',
    albumArtist: '',
    composer: '',
    genre: 'Hip hop',
    year: 2024,
    format: 'flac',
    source: 'upload',
    residency: 'server',
    favourite: false,
    rating: 0,
    bpm: 140,
    musicalKey: '8A',
    energy: 0.8,
    danceability: 0.7,
    valence: 0.5,
    loudnessLufs: -9,
    artworkUrl: null,
    durationMs: 180_000,
    createdAtMs: NOW - 90 * 86_400_000,
    ...partial,
  };
}

const library = [
  track({
    id: 1,
    title: 'Co Ty Oči??',
    artist: 'Yzomandias',
    album: 'Zhůra',
    favourite: true,
    rating: 5,
  }),
  track({
    id: 2,
    title: 'Žluťoučký kůň',
    artist: 'Yzomandias',
    album: 'Zhůra',
    format: 'mp3',
    energy: 0.55,
    bpm: 120,
  }),
  track({
    id: 3,
    title: 'Quiet Piano',
    artist: 'Nils Frahm',
    album: 'Spaces',
    genre: 'Ambient',
    year: 2013,
    bpm: 70,
    musicalKey: '8B',
    energy: 0.2,
    danceability: 0.2,
    valence: 0.4,
  }),
  track({
    id: 4,
    title: 'Trap House',
    artist: 'Nik Tendo',
    album: 'Restart',
    energy: 0.85,
    createdAtMs: NOW - 86_400_000,
  }),
];
const playlists = [{ id: 9, name: 'Czech rap essentials', kind: 'manual', trackIds: [1, 4] }];
const plays = [
  { trackId: 1, title: 'Co Ty Oči??', artist: 'Yzomandias', playedAtMs: NOW - 3600_000 },
  { trackId: 1, title: 'Co Ty Oči??', artist: 'Yzomandias', playedAtMs: NOW - 7200_000 },
  { trackId: 2, title: 'Žluťoučký kůň', artist: 'Yzomandias', playedAtMs: NOW - 3 * 86_400_000 },
];

describe('music discovery search', () => {
  test('diacritics-insensitive ranked search across entity types', () => {
    const result = searchMusicLibrary(library, playlists, 'yzomandias');
    expect(result.tracks.map((hit) => hit.track.id)).toEqual([1, 2]);
    expect(result.artists[0]?.artist).toBe('Yzomandias');
    expect(searchMusicLibrary(library, playlists, 'zlutoucky').tracks[0]?.track.id).toBe(2);
    expect(searchMusicLibrary(library, playlists, 'czech rap').playlists[0]?.playlist.id).toBe(9);
    expect(searchMusicLibrary(library, playlists, 'zhura').albums[0]?.trackCount).toBe(2);
  });

  test('typo tolerance and filters', () => {
    expect(searchMusicLibrary(library, playlists, 'yzomandis').tracks.length).toBeGreaterThan(0);
    expect(
      searchMusicLibrary(library, playlists, 'yzo', { losslessOnly: true }).tracks.map(
        (h) => h.track.id,
      ),
    ).toEqual([1]);
    expect(
      searchMusicLibrary(library, playlists, 'piano', { genre: 'Ambient' }).tracks[0]?.track.id,
    ).toBe(3);
    expect(searchMusicLibrary(library, playlists, 'piano', { yearFrom: 2020 }).tracks).toEqual([]);
    expect(searchMusicLibrary(library, playlists, 'yzo', { types: ['artist'] }).tracks).toEqual([]);
  });
});

describe('music discovery recommendations', () => {
  test('recommendations explain themselves and rotate recent plays down', () => {
    const recs = recommendTracks(library, plays, { nowMs: NOW });
    expect(recs[0]?.track.id).toBe(4);
    expect(recs[0]?.reasons).toContain('genre:Hip hop');
    expect(recs.find((rec) => rec.track.id === 3)?.score ?? 0).toBeLessThan(recs[0]?.score ?? 0);
  });

  test('home sections', () => {
    const home = buildHomeSections(library, plays, { nowMs: NOW });
    expect(home.jumpBackIn.map((entry) => entry.id)).toEqual([1, 2]);
    expect(home.quickPicks[0]?.id).toBe(1);
    expect(home.newInLibrary[0]?.id).toBe(4);
    expect(home.madeForYou.length).toBeGreaterThan(0);
    expect(home.becauseYouListened[0]?.artist).toBe('Yzomandias');
  });

  test('similar artists, top tracks, audio neighbours', () => {
    expect(similarArtists(library, 'Yzomandias')[0]?.artist).toBe('Nik Tendo');
    expect(artistTopTracks(library, plays, 'Yzomandias')[0]).toMatchObject({ plays: 2 });
    expect(audioFeatureNeighbours(library, 1)[0]?.track.id).toBe(4);
  });

  test('recent searches dedupe and cap', () => {
    expect(pushRecentSearch(['Yzomandias'], 'yzomandias')).toEqual(['yzomandias']);
    expect(parseRecentSearches('["a", 3, "b"]')).toEqual(['a', 'b']);
    expect(parseRecentSearches('junk')).toEqual([]);
  });
});
