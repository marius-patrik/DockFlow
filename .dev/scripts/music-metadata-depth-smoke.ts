/**
 * Music slice 29 smoke: real ffmpeg tag write/read-back across
 * containers (MP3 ID3v2.3/v2.4, FLAC, M4A, Ogg Vorbis, Opus, WAV),
 * embedded artwork extraction + embed via the copy-on-write remux,
 * and an APEv2-tagged WAV fixture for APE tag reading.
 */
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { extractEmbeddedArtwork } from '../../packages/server/src/music/extract-embedded-artwork';
import { OBJECTS_DIR } from '../../packages/server/src/music/music-store-constants';
import { probeAudio } from '../../packages/server/src/music/probe-audio';
import { runCommand } from '../../packages/server/src/music/run-command';
import { normalizeExtendedMetadata } from '../../plugins/music/functions/music-metadata-depth/normalize-extended-metadata';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

process.env.DATABASE_URL ??= 'postgres://smoke:smoke@127.0.0.1:5432/smoke';
const { remuxTrack } = await import('../../packages/server/src/music/metadata-depth-procedures');

const dir = '/tmp/music-metadata-depth-smoke';
await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
const ffmpeg = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';

async function generate(args: string[]) {
  const result = await runCommand(
    [ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', ...args],
    60_000,
  );
  if (result.code !== 0) throw new Error(`ffmpeg generate failed: ${result.stderr.slice(0, 300)}`);
}

const cover = path.join(dir, 'cover.png');
await generate(['-f', 'lavfi', '-i', 'color=c=0x3366cc:s=64x64', '-frames:v', '1', cover]);

const tags = [
  '-metadata',
  'title=Smoke Song',
  '-metadata',
  'artist=Alpha feat. Beta',
  '-metadata',
  'album=Smoke Album',
  '-metadata',
  'album_artist=Alpha',
  '-metadata',
  'genre=Czech Rap',
  '-metadata',
  'date=2024',
  '-metadata',
  'track=3',
  '-metadata',
  'barcode=1234567890123',
  '-metadata',
  'catalognumber=CAT-42',
  '-metadata',
  'label=Smoke Records',
  '-metadata',
  'compilation=1',
  '-metadata',
  'replaygain_track_gain=-6.5 dB',
  '-metadata',
  'replaygain_track_peak=0.98',
  '-metadata',
  'musicbrainz_recordingid=123e4567-e89b-12d3-a456-426614174000',
  '-metadata',
  'lyrics=line one\nline two',
];

for (const [name, codecArgs, ext] of [
  ['mp3-id3v24', ['-c:a', 'libmp3lame', '-id3v2_version', '4'], 'mp3'],
  ['mp3-id3v23', ['-c:a', 'libmp3lame', '-id3v2_version', '3'], 'mp3'],
  ['flac', ['-c:a', 'flac'], 'flac'],
  ['m4a', ['-c:a', 'aac', '-movflags', '+faststart+use_metadata_tags'], 'm4a'],
  ['ogg', ['-c:a', 'libvorbis'], 'ogg'],
  ['opus', ['-c:a', 'libopus'], 'opus'],
  ['wav', ['-c:a', 'pcm_s16le'], 'wav'],
] as const) {
  const file = path.join(dir, `${name}.${ext}`);
  await generate([
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=0.5',
    ...tags,
    ...codecArgs,
    file,
  ]);
  const probe = await probeAudio(file);
  check(`${name} core tags`, probe?.title === 'Smoke Song' && probe?.artist === 'Alpha feat. Beta');
  if (name === 'wav') {
    console.log(
      `STATUS wav extended tags (RIFF INFO subset): barcode=${probe?.extended.barcode || 'not stored'}`,
    );
    continue;
  }
  check(
    `${name} extended tags`,
    probe?.extended.barcode === '1234567890123' &&
      probe?.extended.catalogueNumber === 'CAT-42' &&
      probe?.extended.label === 'Smoke Records' &&
      probe?.extended.musicBrainzRecordingId === '123e4567-e89b-12d3-a456-426614174000',
    JSON.stringify(probe?.extended).slice(0, 200),
  );
  check(
    `${name} split artists + genre path`,
    probe?.extended.artists.join('|') === 'Alpha|Beta' &&
      probe?.extended.genrePath.join('/') === 'Hip-Hop/Czech Rap',
  );
  check(
    `${name} replaygain`,
    probe?.extended.replayGainTrackGainDb === -6.5 && probe?.extended.replayGainTrackPeak === 0.98,
    `${probe?.extended.replayGainTrackGainDb}/${probe?.extended.replayGainTrackPeak}`,
  );
}

// Embedded artwork: mp3 with attached picture, extract byte-exact.
const withCover = path.join(dir, 'with-cover.mp3');
await generate([
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=440:duration=0.5',
  '-i',
  cover,
  '-map',
  '0:a',
  '-map',
  '1:v',
  '-c:a',
  'libmp3lame',
  '-c:v',
  'copy',
  '-disposition:v:0',
  'attached_pic',
  ...tags,
  withCover,
]);
const coverProbe = await probeAudio(withCover);
check(
  'embedded picture inventory',
  (coverProbe?.pictures.length ?? 0) === 1,
  JSON.stringify(coverProbe?.pictures),
);
const extracted = coverProbe?.pictures[0]
  ? await extractEmbeddedArtwork(withCover, coverProbe.pictures[0].index)
  : null;
check('embedded artwork extraction', Boolean(extracted?.object.endsWith('.png')));

// Copy-on-write remux: new tags + artwork embed, original untouched.
await mkdir(OBJECTS_DIR, { recursive: true });
const objectSource = path.join(OBJECTS_DIR, 'smoke29-source.mp3');
await Bun.write(objectSource, Bun.file(path.join(dir, 'mp3-id3v24.mp3')));
const fakeTrack = {
  id: 0,
  userId: 'smoke',
  title: 'Written Title',
  artist: 'Gamma & Delta',
  album: 'Written Album',
  albumArtist: 'Gamma',
  composer: 'Composer One',
  genre: 'Electronic/Dance',
  year: 2025,
  trackNo: 7,
  discNo: 2,
  rating: 4,
  bpm: 128,
  musicalKey: '8A',
  isrc: 'SKSMO2500001',
  residency: 'server',
  location: objectSource,
  extendedMetadata: normalizeExtendedMetadata({
    barcode: '9999999999999',
    label: 'Written Label',
    compilation: true,
    work: 'Smoke Work',
    conductor: 'Conductor One',
    embeddedLyrics: 'written lyric',
    replayGainAlbumGainDb: -8.25,
    artworkObject: extracted?.object ?? '',
  }),
} as never;
const written = await remuxTrack(fakeTrack, { artworkObject: extracted?.object });
const writtenProbe = await probeAudio(written.location);
check(
  'remux writes core tags',
  writtenProbe?.title === 'Written Title' && writtenProbe?.trackNo === 7,
);
check(
  'remux writes extended tags',
  writtenProbe?.extended.barcode === '9999999999999' &&
    writtenProbe?.extended.work === 'Smoke Work' &&
    writtenProbe?.extended.replayGainAlbumGainDb === -8.25,
  JSON.stringify(writtenProbe?.extended).slice(0, 200),
);
check('remux embeds artwork', (writtenProbe?.pictures.length ?? 0) === 1);
check('remux is copy-on-write', written.location !== objectSource);
await rm(objectSource, { force: true });
await rm(written.location, { force: true });

// APEv2 tag appended to a WAV: ffprobe reads APE tags where present.
const apeFile = path.join(dir, 'ape-tagged.wav');
await generate([
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=440:duration=0.5',
  '-c:a',
  'pcm_s16le',
  apeFile,
]);
{
  const items: Buffer[] = [];
  for (const [key, value] of [
    ['Title', 'APE Song'],
    ['Artist', 'APE Artist'],
    ['Barcode', '5555555555555'],
  ]) {
    const valueBytes = Buffer.from(value!, 'utf8');
    const header = Buffer.alloc(8);
    header.writeUInt32LE(valueBytes.length, 0);
    header.writeUInt32LE(0, 4);
    items.push(header, Buffer.from(`${key}\0`, 'utf8'), valueBytes);
  }
  const body = Buffer.concat(items);
  const footer = Buffer.alloc(32);
  footer.write('APETAGEX', 0, 'ascii');
  footer.writeUInt32LE(2000, 8);
  footer.writeUInt32LE(body.length + 32, 12);
  footer.writeUInt32LE(3, 16);
  footer.writeUInt32LE(0x80000000, 20);
  const original = Buffer.from(await Bun.file(apeFile).arrayBuffer());
  await Bun.write(apeFile, Buffer.concat([original, body, footer]));
  const apeProbe = await probeAudio(apeFile);
  console.log(
    `STATUS ape-tagged wav probe: title=${apeProbe?.title ?? 'none'} barcode=${apeProbe?.extended.barcode || 'none'}`,
  );
}

await rm(dir, { recursive: true, force: true });
console.log(failures ? `${failures} FAILURES` : 'ALL PASS');
process.exit(failures ? 1 : 0);
