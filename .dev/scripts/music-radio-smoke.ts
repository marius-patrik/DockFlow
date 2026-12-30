import assert from 'node:assert/strict';
import { dedupeRadioStations } from '../../packages/client/src/lib/dedupe-radio-stations';
import { isHlsStream } from '../../packages/client/src/lib/is-hls-stream';
import { isPlaylistUrl } from '../../packages/client/src/lib/is-playlist-url';
import { normalizeRadioStation } from '../../packages/client/src/lib/normalize-radio-station';
import { normalizeRadioUrl } from '../../packages/client/src/lib/normalize-radio-url';
import { parseIcyStreamTitle } from '../../packages/client/src/lib/parse-icy-stream-title';
import { parseRadioBrowserStation } from '../../packages/client/src/lib/parse-radio-browser-station';
import { radioBrowserSearchParams } from '../../packages/client/src/lib/radio-browser-search-params';
import { sortSavedStations } from '../../packages/client/src/lib/sort-saved-stations';
import { splitIcyTitle } from '../../packages/client/src/lib/split-icy-title';
import { streamUrlFromPlaylist } from '../../packages/client/src/lib/stream-url-from-playlist';

// URL validation: http(s) only, no embedded credentials.
assert.equal(
  normalizeRadioUrl('https://ice.example.com/radio.mp3'),
  'https://ice.example.com/radio.mp3',
);
assert.equal(normalizeRadioUrl('ftp://ice.example.com/radio'), null);
assert.equal(normalizeRadioUrl('https://user:pass@ice.example.com/radio'), null);
assert.equal(normalizeRadioUrl('not a url'), null);
assert.equal(isHlsStream('https://example.com/live/stream.m3u8?token=x'), true);
assert.equal(isHlsStream('https://example.com/live/stream.mp3'), false);
assert.equal(isPlaylistUrl('https://example.com/listen.pls'), true);
assert.equal(isPlaylistUrl('https://example.com/listen.m3u'), true);
assert.equal(isPlaylistUrl('https://example.com/live.m3u8'), false);

// Station normalisation clamps and rejects.
const station = normalizeRadioStation({
  name: '  Radio Test  ',
  streamUrl: 'https://ice.example.com/test',
  codec: 'mp3',
  bitrate: 99999,
});
assert.equal(station?.name, 'Radio Test');
assert.equal(station?.codec, 'MP3');
assert.equal(station?.bitrate, 2000);
assert.equal(normalizeRadioStation({ name: '', streamUrl: 'https://x.example.com' }), null);

// Radio Browser mapping + dedupe keeps the most-clicked duplicate.
const directory = [
  parseRadioBrowserStation({
    stationuuid: 'a',
    name: 'Jazz FM',
    url: 'https://old.example.com/jazz',
    url_resolved: 'https://ice.example.com/jazz',
    homepage: 'https://jazz.example.com',
    favicon: '',
    country: 'Slovakia',
    language: 'slovak',
    tags: 'jazz,smooth',
    codec: 'MP3',
    bitrate: 128,
    votes: 10,
    clickcount: 100,
    lastcheckok: 1,
  }),
  parseRadioBrowserStation({
    stationuuid: 'b',
    name: 'Jazz FM mirror',
    url_resolved: 'https://ice.example.com/jazz',
    country: 'Slovakia',
    language: 'slovak',
    tags: 'jazz',
    codec: 'MP3',
    bitrate: 128,
    votes: 1,
    clickcount: 5,
    lastcheckok: 1,
  }),
  parseRadioBrowserStation({ name: 'Broken', url_resolved: 'gopher://nope' }),
].filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
assert.equal(directory.length, 2);
const deduped = dedupeRadioStations(directory);
assert.equal(deduped.length, 1);
assert.equal(deduped[0]?.externalId, 'a');
assert.equal(deduped[0]?.lastCheckOk, true);

const params = radioBrowserSearchParams({ country: 'Slovakia', tag: 'jazz', limit: 500 });
assert.equal(params.get('country'), 'Slovakia');
assert.equal(params.get('tag'), 'jazz');
assert.equal(params.get('hidebroken'), 'true');
assert.equal(params.get('limit'), '100');

// PLS / M3U playlist extraction.
assert.equal(
  streamUrlFromPlaylist(
    '[playlist]\nNumberOfEntries=1\nFile1=https://ice.example.com/a.mp3\nTitle1=A',
  ),
  'https://ice.example.com/a.mp3',
);
assert.equal(
  streamUrlFromPlaylist('#EXTM3U\n#EXTINF:-1,Radio\nhttps://ice.example.com/b.mp3\n'),
  'https://ice.example.com/b.mp3',
);
assert.equal(streamUrlFromPlaylist('#EXTM3U\n# nothing here'), null);

// ICY metadata: audio prefix, length byte, StreamTitle block.
const metaint = 16;
const block = "StreamTitle='Yzomandias - Co Ty Oči??';StreamUrl='';";
const blockBytes = new TextEncoder().encode(block);
const paddedLength = Math.ceil(blockBytes.length / 16) * 16;
const prefix = new Uint8Array(metaint + 1 + paddedLength);
prefix[metaint] = paddedLength / 16;
prefix.set(blockBytes, metaint + 1);
assert.equal(parseIcyStreamTitle(prefix, metaint), 'Yzomandias - Co Ty Oči??');
assert.equal(parseIcyStreamTitle(prefix, 0), null);
assert.deepEqual(splitIcyTitle('Yzomandias - Co Ty Oči??'), {
  artist: 'Yzomandias',
  title: 'Co Ty Oči??',
});
assert.deepEqual(splitIcyTitle('Just a title'), { artist: '', title: 'Just a title' });

// Saved ordering: favourites, then recent, then name.
const sorted = sortSavedStations([
  { id: 1, name: 'Beta', favourite: false, lastPlayedAt: '2026-12-27T10:00:00Z', playCount: 1 },
  { id: 2, name: 'Alpha', favourite: true, lastPlayedAt: null, playCount: 0 },
  { id: 3, name: 'Gamma', favourite: false, lastPlayedAt: '2026-12-27T12:00:00Z', playCount: 2 },
]);
assert.deepEqual(
  sorted.map((entry) => entry.id),
  [2, 3, 1],
);

// MCP projection: radio procedures ride the music router.
process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { musicRouter } = await import('../../packages/server/src/music');
const procedures = Object.keys(
  (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of [
  'radioStations',
  'radioSearch',
  'radioAddStation',
  'radioToggleFavourite',
  'radioRemoveStation',
  'radioRecordPlay',
  'radioNowPlaying',
]) {
  assert.ok(procedures.includes(name), `missing music.${name}`);
}

console.log('music-radio-smoke: all ok');
