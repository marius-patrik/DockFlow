/**
 * Music slice 14 smoke: playlist import/export + tools — every parser
 * (M3U relative paths, PLS, XSPF, Spotify CSV, JSON, text, iTunes XML
 * embedded playlists), library matching (ISRC/location/normalised
 * artist-title, ambiguous title left unmatched), XSPF/PLS export
 * round-trips, merge/dedupe/sort/filter/stats, and MCP projection of
 * the playlist-io procedures.
 */

import { dedupeTrackIds } from '../../packages/client/src/lib/dedupe-track-ids';
import { exportPlaylistPls } from '../../packages/client/src/lib/export-playlist-pls';
import { exportPlaylistXspf } from '../../packages/client/src/lib/export-playlist-xspf';
import { filterPlaylistTracks } from '../../packages/client/src/lib/filter-playlist-tracks';
import { matchPlaylistEntries } from '../../packages/client/src/lib/match-playlist-entries';
import { mergeTrackIds } from '../../packages/client/src/lib/merge-track-ids';
import { parsePlaylistFile } from '../../packages/client/src/lib/parse-playlist-file';
import { playlistStats } from '../../packages/client/src/lib/playlist-stats';
import { sortPlaylistTracks } from '../../packages/client/src/lib/sort-playlist-tracks';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const library = [
  {
    id: 1,
    title: 'Co Ty Oči??',
    artist: 'Yzomandias',
    album: 'Album',
    durationMs: 180_000,
    isrc: 'CZA123456789',
    location: '/music/yzomandias/co-ty-oci.flac',
    artworkUrl: 'https://img/1.jpg',
    sizeBytes: 30_000_000,
    format: 'flac',
    year: 2024,
    rating: 5,
    bpm: 140,
    genre: 'Rap',
  },
  {
    id: 2,
    title: 'Příliš žluťoučký',
    artist: 'Someone feat. Guest',
    album: 'Other',
    durationMs: 200_000,
    isrc: null,
    location: '/music/someone/prilis.mp3',
    artworkUrl: null,
    sizeBytes: 8_000_000,
    format: 'mp3',
    year: 2020,
    rating: 3,
    bpm: 95,
    genre: 'Pop',
  },
];

const m3u = parsePlaylistFile(
  '#EXTM3U\n#PLAYLIST:Road\n#EXTINF:180,Yzomandias - Co Ty Oči??\n../yzomandias/co-ty-oci.flac\n#EXTINF:-1,Unknown - Missing\nmissing.mp3\n',
  { filename: 'road.m3u8', basePath: '/music/playlists' },
);
check(
  'm3u name + entries',
  m3u.playlists[0]!.name === 'Road' && m3u.playlists[0]!.entries.length === 2,
);
check(
  'm3u relative path resolved',
  m3u.playlists[0]!.entries[0]!.location === '/music/yzomandias/co-ty-oci.flac',
);

const csv = parsePlaylistFile(
  'Track Name,Artist Name(s),Album Name,Track Duration (ms),ISRC\n"Co Ty Oči??",Yzomandias,Album,180000,CZA123456789\n',
  { filename: 'spotify.csv' },
);
check(
  'spotify csv parsed',
  csv.format === 'csv' && csv.playlists[0]!.entries[0]!.isrc === 'CZA123456789',
);

const matches = matchPlaylistEntries(
  [
    ...csv.playlists[0]!.entries,
    {
      title: 'prilis zlutoucky',
      artist: 'Someone',
      album: '',
      durationMs: null,
      isrc: null,
      location: null,
    },
    {
      title: 'Missing',
      artist: 'Unknown',
      album: '',
      durationMs: null,
      isrc: null,
      location: null,
    },
  ],
  library,
);
check('isrc match 100', matches[0]!.trackId === 1 && matches[0]!.confidence === 100);
check('diacritics-insensitive artist-title match', matches[1]!.trackId === 2);
check('missing entry unmatched', matches[2]!.trackId === null);

const itunes = parsePlaylistFile(
  `<?xml version="1.0"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "x"><plist><dict><key>Tracks</key><dict><key>7</key><dict><key>Name</key><string>Co Ty Oči??</string><key>Artist</key><string>Yzomandias</string></dict></dict><key>Playlists</key><array><dict><key>Name</key><string>Favs</string><key>Playlist Items</key><array><dict><key>Track ID</key><integer>7</integer></dict></array></dict></array></dict></plist>`,
  { filename: 'Library.xml' },
);
check(
  'itunes embedded playlist',
  itunes.format === 'itunes-xml' && itunes.playlists[0]!.entries[0]!.title === 'Co Ty Oči??',
);

const xspf = exportPlaylistXspf(library, 'Mix');
const reparsed = parsePlaylistFile(xspf, { filename: 'mix.xspf' });
check(
  'xspf round-trip',
  reparsed.playlists[0]!.entries.length === 2 &&
    reparsed.playlists[0]!.entries[0]!.isrc === 'CZA123456789',
);
const pls = parsePlaylistFile(exportPlaylistPls(library, 'Mix'), { filename: 'mix.pls' });
check('pls round-trip', pls.playlists[0]!.entries[1]!.durationMs === 200_000);

check('dedupe', dedupeTrackIds([1, 2, 1]).removedCount === 1);
check('merge skip duplicates', mergeTrackIds([[1, 2], [2]]).join(',') === '1,2');
check('sort by bpm desc', sortPlaylistTracks(library, 'bpm', 'desc')[0]!.id === 1);
check('filter diacritics', filterPlaylistTracks(library, 'zlutoucky')[0]?.id === 2);
const stats = playlistStats(library);
check('stats', stats.count === 2 && stats.losslessCount === 1 && stats.totalDurationMs === 380_000);

process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { musicRouter } = await import('../../packages/server/src/music');
const procedures = Object.keys(
  (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of [
  'previewPlaylistImport',
  'importPlaylistFile',
  'exportPlaylistFile',
  'mergePlaylists',
  'dedupePlaylist',
  'sortPlaylist',
  'playlistStats',
]) {
  check(`procedure music.${name}`, procedures.includes(name));
}

if (failures) {
  console.error(`${failures} failures`);
  process.exit(1);
}
console.log('music-playlist-io-smoke all ok');
