/**
 * Music slice 15 smoke: global search (diacritics, typo tolerance,
 * filters, entity grouping), home sections, recommendations with
 * reasons, similar artists, artist top tracks, audio-feature
 * neighbours, recent-search maintenance, and MCP projection of the
 * discovery procedures.
 */

import { artistTopTracks } from '../../packages/client/src/lib/artist-top-tracks';
import { audioFeatureNeighbours } from '../../packages/client/src/lib/audio-feature-neighbours';
import { buildHomeSections } from '../../packages/client/src/lib/build-home-sections';
import type { DiscoveryTrack } from '../../packages/client/src/lib/music-discovery';
import { pushRecentSearch } from '../../packages/client/src/lib/push-recent-search';
import { recommendTracks } from '../../packages/client/src/lib/recommend-tracks';
import { searchMusicLibrary } from '../../packages/client/src/lib/search-music-library';
import { similarArtists } from '../../packages/client/src/lib/similar-artists';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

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
  track({ id: 3, title: 'Quiet Piano', artist: 'Nils Frahm', genre: 'Ambient', energy: 0.2 }),
  track({
    id: 4,
    title: 'Trap House',
    artist: 'Nik Tendo',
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

check(
  'search diacritics',
  searchMusicLibrary(library, playlists, 'zlutoucky').tracks[0]?.track.id === 2,
);
check('search typo', searchMusicLibrary(library, playlists, 'yzomandis').tracks.length > 0);
check(
  'search playlist',
  searchMusicLibrary(library, playlists, 'czech rap').playlists[0]?.playlist.id === 9,
);
check(
  'search lossless filter',
  searchMusicLibrary(library, playlists, 'yzo', { losslessOnly: true }).tracks.length === 1,
);
const home = buildHomeSections(library, plays, { nowMs: NOW });
check('home jump back in', home.jumpBackIn.map((entry) => entry.id).join(',') === '1,2');
check('home made for you', home.madeForYou[0]?.track.id === 4);
check('because you listened', home.becauseYouListened[0]?.artist === 'Yzomandias');
check(
  'recommendations reasons',
  (recommendTracks(library, plays, { nowMs: NOW })[0]?.reasons.length ?? 0) > 0,
);
check('similar artists', similarArtists(library, 'Yzomandias')[0]?.artist === 'Nik Tendo');
check('artist top tracks', artistTopTracks(library, plays, 'Yzomandias')[0]?.plays === 2);
check('audio neighbours', audioFeatureNeighbours(library, 1)[0]?.track.id === 4);
check('recent searches', pushRecentSearch(['a'], 'b').join(',') === 'b,a');

process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { musicRouter } = await import('../../packages/server/src/music');
const procedures = Object.keys(
  (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of [
  'globalSearch',
  'home',
  'recommendations',
  'similarArtists',
  'artistTopTracks',
  'audioNeighbours',
]) {
  check(`procedure music.${name}`, procedures.includes(name));
}

if (failures) {
  console.error(`${failures} failures`);
  process.exit(1);
}
console.log('music-discovery-smoke all ok');
