import { describe, expect, test } from 'bun:test';
import { dedupeTrackIds } from '../../../packages/client/src/lib/dedupe-track-ids';
import { detectPlaylistFormat } from '../../../packages/client/src/lib/detect-playlist-format';
import { exportPlaylistPls } from '../../../packages/client/src/lib/export-playlist-pls';
import { exportPlaylistXspf } from '../../../packages/client/src/lib/export-playlist-xspf';
import { filterPlaylistTracks } from '../../../packages/client/src/lib/filter-playlist-tracks';
import { matchPlaylistEntries } from '../../../packages/client/src/lib/match-playlist-entries';
import { mergeTrackIds } from '../../../packages/client/src/lib/merge-track-ids';
import { normalizeForMatch } from '../../../packages/client/src/lib/normalize-for-match';
import { parsePlaylistFile } from '../../../packages/client/src/lib/parse-playlist-file';
import { playlistStats } from '../../../packages/client/src/lib/playlist-stats';
import { resolvePlaylistLocation } from '../../../packages/client/src/lib/resolve-playlist-location';
import { sortPlaylistTracks } from '../../../packages/client/src/lib/sort-playlist-tracks';

const library = [
  {
    id: 1,
    title: 'Co Ty Oči??',
    artist: 'Yzomandias',
    album: 'Album',
    durationMs: 180_000,
    isrc: 'CZA123456789',
    location: '/music/yzomandias/co-ty-oci.flac',
  },
  {
    id: 2,
    title: 'Příliš žluťoučký',
    artist: 'Someone feat. Guest',
    album: 'Other',
    durationMs: 200_000,
    isrc: null,
    location: '/music/someone/prilis.mp3',
  },
  {
    id: 3,
    title: 'Intro',
    artist: 'A',
    album: 'One',
    durationMs: 60_000,
    isrc: null,
    location: null,
  },
  {
    id: 4,
    title: 'Intro',
    artist: 'B',
    album: 'Two',
    durationMs: 61_000,
    isrc: null,
    location: null,
  },
];

describe('playlist file parsing', () => {
  test('m3u with EXTINF, name and relative path resolution', () => {
    const parsed = parsePlaylistFile(
      '#EXTM3U\n#PLAYLIST:Road\n#EXTINF:180,Yzomandias - Co Ty Oči??\n../yzomandias/co-ty-oci.flac\n',
      { filename: 'road.m3u8', basePath: '/music/playlists' },
    );
    expect(parsed.format).toBe('m3u');
    expect(parsed.playlists[0]!.name).toBe('Road');
    expect(parsed.playlists[0]!.entries[0]).toMatchObject({
      artist: 'Yzomandias',
      title: 'Co Ty Oči??',
      durationMs: 180_000,
      location: '/music/yzomandias/co-ty-oci.flac',
    });
    expect(resolvePlaylistLocation('a/b.mp3', '/music')).toBe('/music/a/b.mp3');
    expect(resolvePlaylistLocation('https://x/y.mp3', '/music')).toBe('https://x/y.mp3');
  });

  test('pls, xspf, text and json', () => {
    const pls = parsePlaylistFile(
      '[playlist]\nFile1=/music/a.mp3\nTitle1=A - Intro\nLength1=60\nNumberOfEntries=1\nVersion=2\n',
    );
    expect(pls.format).toBe('pls');
    expect(pls.playlists[0]!.entries[0]).toMatchObject({ artist: 'A', durationMs: 60_000 });

    const xspf = parsePlaylistFile(
      '<?xml version="1.0"?><playlist xmlns="http://xspf.org/ns/0/"><title>Mix &amp; More</title><trackList><track><title>Co Ty Oči??</title><creator>Yzomandias</creator><duration>180000</duration><identifier>urn:isrc:CZA123456789</identifier></track></trackList></playlist>',
    );
    expect(xspf.format).toBe('xspf');
    expect(xspf.playlists[0]!.name).toBe('Mix & More');
    expect(xspf.playlists[0]!.entries[0]!.isrc).toBe('CZA123456789');

    const text = parsePlaylistFile('1. Yzomandias – Co Ty Oči??\n# comment\nA - Intro\n');
    expect(text.format).toBe('text');
    expect(text.playlists[0]!.entries).toHaveLength(2);

    const json = parsePlaylistFile(
      JSON.stringify({
        name: 'Exported',
        tracks: [{ trackName: 'Intro', artistName: 'B', albumName: 'Two', durationMs: 61000 }],
      }),
    );
    expect(json.playlists[0]!.name).toBe('Exported');
    expect(json.playlists[0]!.entries[0]!.artist).toBe('B');
  });

  test('spotify-style csv with quoted cells and ISRC', () => {
    const parsed = parsePlaylistFile(
      'Track Name,Artist Name(s),Album Name,Track Duration (ms),ISRC,Track URI\n"Co Ty Oči??","Yzomandias","Album, Deluxe",180000,CZA123456789,spotify:track:xyz\n',
      { filename: 'spotify.csv' },
    );
    expect(parsed.format).toBe('csv');
    expect(parsed.playlists[0]!.entries[0]).toMatchObject({
      title: 'Co Ty Oči??',
      album: 'Album, Deluxe',
      durationMs: 180_000,
      isrc: 'CZA123456789',
      location: null,
    });
  });

  test('itunes xml library with embedded playlist', () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Tracks</key><dict>
<key>101</key><dict><key>Track ID</key><integer>101</integer><key>Name</key><string>Co Ty Oči??</string><key>Artist</key><string>Yzomandias</string><key>Album</key><string>Album</string><key>Total Time</key><integer>180000</integer><key>Location</key><string>file:///music/yzomandias/co-ty-oci.flac</string></dict>
<key>102</key><dict><key>Track ID</key><integer>102</integer><key>Name</key><string>Intro</string><key>Artist</key><string>B</string></dict>
</dict>
<key>Playlists</key><array>
<dict><key>Name</key><string>Library</string><key>Playlist Items</key><array><dict><key>Track ID</key><integer>101</integer></dict></array></dict>
<dict><key>Name</key><string>Favourites</string><key>Playlist Items</key><array><dict><key>Track ID</key><integer>102</integer></dict><dict><key>Track ID</key><integer>101</integer></dict></array></dict>
</array></dict></plist>`;
    const parsed = parsePlaylistFile(xml, { filename: 'Library.xml' });
    expect(parsed.format).toBe('itunes-xml');
    expect(parsed.playlists).toHaveLength(1);
    expect(parsed.playlists[0]!.name).toBe('Favourites');
    expect(parsed.playlists[0]!.entries.map((item) => item.title)).toEqual([
      'Intro',
      'Co Ty Oči??',
    ]);
    expect(parsed.playlists[0]!.entries[1]!.location).toBe('/music/yzomandias/co-ty-oci.flac');
  });

  test('format detection by content', () => {
    expect(detectPlaylistFormat('#EXTM3U\n#EXTINF:1,A - B\na.mp3')).toBe('m3u');
    expect(detectPlaylistFormat('[playlist]\nFile1=a.mp3')).toBe('pls');
    expect(detectPlaylistFormat('[{"title":"x"}]')).toBe('json');
    expect(detectPlaylistFormat('A - B')).toBe('text');
  });
});

describe('library matching', () => {
  test('isrc, location, normalised artist-title, ambiguous title unmatched', () => {
    const matches = matchPlaylistEntries(
      [
        {
          title: 'Different',
          artist: 'Who',
          album: '',
          durationMs: null,
          isrc: 'CZA123456789',
          location: null,
        },
        {
          title: 'whatever',
          artist: '',
          album: '',
          durationMs: null,
          isrc: null,
          location: 'relative/prilis.mp3',
        },
        {
          title: 'prilis zlutoucky',
          artist: 'Someone',
          album: 'Other',
          durationMs: 200_500,
          isrc: null,
          location: null,
        },
        { title: 'Intro', artist: '', album: '', durationMs: null, isrc: null, location: null },
        {
          title: 'Missing Song',
          artist: 'Nobody',
          album: '',
          durationMs: null,
          isrc: null,
          location: null,
        },
      ],
      library,
    );
    expect(matches.map((match) => [match.trackId, match.method])).toEqual([
      [1, 'isrc'],
      [2, 'location'],
      [2, 'artist-title'],
      [null, null],
      [null, null],
    ]);
    expect(matches[2]!.confidence).toBe(100);
    expect(normalizeForMatch('Příliš (feat. X) [Explicit]')).toBe('prilis');
  });
});

describe('playlist tools and export', () => {
  const tracks = library.map((track, index) => ({
    ...track,
    artworkUrl: index < 2 ? `https://img/${index}.jpg` : null,
    sizeBytes: 1000 * (index + 1),
    format: index === 0 ? 'flac' : 'mp3',
    year: 2020 + index,
    rating: index,
    bpm: 90 + index * 10,
    genre: index % 2 ? 'Rap' : 'Pop',
  }));

  test('dedupe, merge, sort, filter, stats', () => {
    expect(dedupeTrackIds([1, 2, 1, 3, 2])).toEqual({ trackIds: [1, 2, 3], removedCount: 2 });
    expect(
      mergeTrackIds([
        [1, 2],
        [2, 3],
      ]),
    ).toEqual([1, 2, 3]);
    expect(mergeTrackIds([[1], [1]], false)).toEqual([1, 1]);
    expect(sortPlaylistTracks(tracks, 'bpm', 'desc').map((track) => track.id)).toEqual([
      4, 3, 2, 1,
    ]);
    expect(sortPlaylistTracks(tracks, 'rating').map((track) => track.id)).toEqual([4, 3, 2, 1]);
    expect(filterPlaylistTracks(tracks, 'zlutoucky').map((track) => track.id)).toEqual([2]);
    const stats = playlistStats(tracks);
    expect(stats.count).toBe(4);
    expect(stats.totalDurationMs).toBe(501_000);
    expect(stats.losslessCount).toBe(1);
    expect(stats.artworkUrls).toHaveLength(2);
  });

  test('xspf and pls export round-trip through the parser', () => {
    const xspf = exportPlaylistXspf(tracks.slice(0, 2), 'Mix & More');
    const parsedXspf = parsePlaylistFile(xspf, { filename: 'mix.xspf' });
    expect(parsedXspf.playlists[0]!.name).toBe('Mix & More');
    expect(parsedXspf.playlists[0]!.entries[0]).toMatchObject({
      title: 'Co Ty Oči??',
      isrc: 'CZA123456789',
    });
    const pls = exportPlaylistPls(tracks.slice(0, 1), 'One');
    const parsedPls = parsePlaylistFile(pls, { filename: 'one.pls' });
    expect(parsedPls.playlists[0]!.entries[0]!.location).toBe('/music/yzomandias/co-ty-oci.flac');
    expect(parsedPls.playlists[0]!.entries[0]!.durationMs).toBe(180_000);
  });
});
