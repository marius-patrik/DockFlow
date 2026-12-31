import { describe, expect, test } from 'bun:test';
import { buildAudioTrackArgs } from '../../../packages/client/src/lib/build-audio-track-args';
import { buildCaptureArgs } from '../../../packages/client/src/lib/build-capture-args';
import { buildDiscExtractArgs } from '../../../packages/client/src/lib/build-disc-extract-args';
import { classifyDisc } from '../../../packages/client/src/lib/classify-disc';
import { freedbDiscId } from '../../../packages/client/src/lib/freedb-disc-id';
import { parseDirectoryRecords } from '../../../packages/client/src/lib/parse-directory-records';
import { parseVolumeDescriptor } from '../../../packages/client/src/lib/parse-volume-descriptor';
import { validateCaptureDevice } from '../../../packages/client/src/lib/validate-capture-device';
import { CAPTURE_PROFILES } from '../../../packages/client/src/lib/video-disc';
import { parseCueSheet } from '../../../packages/client/src/lib/video-disc-parse-cue-sheet';

describe('classifyDisc', () => {
  test('dvd titles group VOB parts, menu excluded, main feature largest', () => {
    const disc = classifyDisc([
      { path: 'VIDEO_TS/VIDEO_TS.IFO', sizeBytes: 10 },
      { path: 'VIDEO_TS/VIDEO_TS.VOB', sizeBytes: 100 },
      { path: 'VIDEO_TS/VTS_01_0.VOB', sizeBytes: 50 },
      { path: 'VIDEO_TS/VTS_01_1.VOB', sizeBytes: 1000 },
      { path: 'VIDEO_TS/VTS_01_2.VOB', sizeBytes: 900 },
      { path: 'VIDEO_TS/VTS_02_1.VOB', sizeBytes: 300 },
    ]);
    expect(disc.kind).toBe('dvd');
    expect(disc.titles).toHaveLength(2);
    expect(disc.titles[0]?.files).toEqual(['VIDEO_TS/VTS_01_1.VOB', 'VIDEO_TS/VTS_01_2.VOB']);
    expect(disc.titles[0]?.mainFeature).toBe(true);
    expect(disc.menus.present).toBe(true);
    expect(disc.encryption.status).toBe('css-unknown');
  });

  test('bluray streams + playlists, AACS reported plainly', () => {
    const disc = classifyDisc([
      { path: 'AACS/Unit_Key_RO.inf', sizeBytes: 10 },
      { path: 'BDMV/STREAM/00000.m2ts', sizeBytes: 5000 },
      { path: 'BDMV/STREAM/00001.m2ts', sizeBytes: 200 },
      { path: 'BDMV/PLAYLIST/00000.mpls', sizeBytes: 100 },
    ]);
    expect(disc.kind).toBe('bluray');
    expect(disc.encryption.status).toBe('aacs');
    expect(disc.titles.filter((t) => t.playable)).toHaveLength(2);
    expect(disc.titles.find((t) => t.mainFeature)?.id).toBe('stream-00000');
    expect(disc.titles.find((t) => t.kind === 'bluray-playlist')?.playable).toBe(false);
  });

  test('vcd, svcd, audiocd, data', () => {
    expect(classifyDisc([{ path: 'MPEGAV/AVSEQ01.DAT', sizeBytes: 5 }]).kind).toBe('vcd');
    expect(
      classifyDisc([
        { path: 'MPEG2/AVSEQ01.MPG', sizeBytes: 5 },
        { path: 'SVCD/INFO.SVD', sizeBytes: 1 },
      ]).kind,
    ).toBe('svcd');
    const cd = classifyDisc([
      { path: 'Track02.cda', sizeBytes: 44 },
      { path: 'Track01.cda', sizeBytes: 44 },
    ]);
    expect(cd.kind).toBe('audiocd');
    expect(cd.titles[0]?.label).toBe('TRACK01.CDA');
    expect(classifyDisc([{ path: 'readme.txt', sizeBytes: 1 }]).kind).toBe('data');
    expect(classifyDisc([]).kind).toBe('unknown');
  });
});

function sector(type: number, joliet: boolean): Uint8Array {
  const b = new Uint8Array(2048);
  b[0] = type;
  b.set([0x43, 0x44, 0x30, 0x30, 0x31], 1); // CD001
  const label = 'MY_DISC';
  if (joliet) {
    b.set([0x25, 0x2f, 0x45], 88); // %/E
    [...label].forEach((c, i) => {
      b[40 + i * 2 + 1] = c.charCodeAt(0);
    });
  } else {
    [...label].forEach((c, i) => {
      b[40 + i] = c.charCodeAt(0);
    });
  }
  b[128] = 0;
  b[129] = 8; // block size 2048 LE
  const root = 156;
  b[root] = 34;
  b[root + 2] = 20; // root extent
  b[root + 10] = 0;
  b[root + 11] = 8; // root size 2048
  return b;
}

describe('ISO9660', () => {
  test('primary + joliet volume descriptors', () => {
    const primary = parseVolumeDescriptor(sector(1, false));
    expect(primary?.label).toBe('MY_DISC');
    expect(primary?.rootExtent).toBe(20);
    expect(primary?.joliet).toBe(false);
    const joliet = parseVolumeDescriptor(sector(2, true));
    expect(joliet?.joliet).toBe(true);
    expect(joliet?.label).toBe('MY_DISC');
    expect(parseVolumeDescriptor(new Uint8Array(2048))).toBeNull();
  });

  test('directory records skip . and .., strip ;1', () => {
    const rec = (name: string, extent: number, size: number, dir: boolean) => {
      const nameBytes =
        name === '.' ? [0] : name === '..' ? [1] : [...name].map((c) => c.charCodeAt(0));
      const len = 33 + nameBytes.length + (nameBytes.length % 2 === 0 ? 1 : 0);
      const b = new Uint8Array(len);
      b[0] = len;
      b[2] = extent;
      b[10] = size & 0xff;
      b[11] = (size >> 8) & 0xff;
      b[25] = dir ? 2 : 0;
      b[32] = nameBytes.length;
      b.set(nameBytes, 33);
      return b;
    };
    const data = new Uint8Array(2048);
    let off = 0;
    for (const r of [
      rec('.', 20, 2048, true),
      rec('..', 20, 2048, true),
      rec('VIDEO_TS', 21, 2048, true),
      rec('VTS_01_1.VOB;1', 100, 5000, false),
    ]) {
      data.set(r, off);
      off += r.length;
    }
    const entries = parseDirectoryRecords(data, false);
    expect(entries).toEqual([
      { name: 'VIDEO_TS', extent: 21, size: 2048, isDir: true },
      { name: 'VTS_01_1.VOB', extent: 100, size: 5000, isDir: false },
    ]);
  });
});

describe('CUE + freedb', () => {
  test('parse tracks with MSF starts', () => {
    const sheet = parseCueSheet(
      'PERFORMER "Yzomandias"\nTITLE "Album"\nFILE "album.wav" WAVE\n  TRACK 01 AUDIO\n    TITLE "One"\n    INDEX 01 00:00:00\n  TRACK 02 AUDIO\n    INDEX 01 03:24:37\n',
    );
    expect(sheet.file).toBe('album.wav');
    expect(sheet.performer).toBe('Yzomandias');
    expect(sheet.tracks).toHaveLength(2);
    expect(sheet.tracks[1]?.startSec).toBeCloseTo(204 + 37 / 75, 5);
  });

  test('freedb id shape + stability', () => {
    const id = freedbDiscId([0, 204.49, 400], 600);
    expect(id).toMatch(/^[0-9a-f]{8}$/);
    expect(freedbDiscId([0, 204.49, 400], 600)).toBe(id);
    expect(freedbDiscId([0, 100], 600)).not.toBe(id);
  });
});

describe('argv builders', () => {
  test('disc extract concat + copy', () => {
    const args = buildDiscExtractArgs(
      'ffmpeg',
      ['/a/VTS_01_1.VOB', '/a/VTS_01_2.VOB'],
      '/out/t.mkv',
    );
    expect(args).toContain('concat:/a/VTS_01_1.VOB|/a/VTS_01_2.VOB');
    expect(args).toContain('copy');
    expect(buildDiscExtractArgs('ffmpeg', ['/a/00000.m2ts'], '/out/t.mkv')).toContain(
      '/a/00000.m2ts',
    );
  });

  test('audio track slice', () => {
    const args = buildAudioTrackArgs('ffmpeg', '/a/album.wav', 204.5, 400, '/out/02.flac');
    expect(args).toContain('204.500');
    expect(args).toContain('flac');
  });

  test('capture per platform + device validation', () => {
    const profile = CAPTURE_PROFILES[0]!;
    const cam = buildCaptureArgs('ffmpeg', {
      kind: 'camera',
      platform: 'linux',
      device: '/dev/video0',
      audioDevice: 'default',
      profile,
      durationSec: null,
      playlistPath: '/cache/cap/index.m3u8',
    });
    expect(cam).toContain('v4l2');
    expect(cam).toContain('alsa');
    expect(cam).toContain('/cache/cap/seg%05d.ts');
    const screen = buildCaptureArgs('ffmpeg', {
      kind: 'screen',
      platform: 'win32',
      device: '',
      profile,
      durationSec: 60,
      playlistPath: '/cache/cap/index.m3u8',
    });
    expect(screen).toContain('gdigrab');
    expect(screen).toContain('desktop');
    const mic = buildCaptureArgs('ffmpeg', {
      kind: 'microphone',
      platform: 'darwin',
      device: '1',
      profile: CAPTURE_PROFILES[4]!,
      durationSec: null,
      playlistPath: '/cache/cap/index.m3u8',
    });
    expect(mic).toContain('avfoundation');
    expect(mic).toContain('none:1');
    expect(mic).toContain('-vn');
    expect(validateCaptureDevice('camera', 'linux', '/dev/video0')).toBeNull();
    expect(validateCaptureDevice('camera', 'linux', '/etc/passwd')).not.toBeNull();
    expect(validateCaptureDevice('screen', 'linux', ':0.0')).toBeNull();
    expect(validateCaptureDevice('microphone', 'linux', 'hw:0,0')).toBeNull();
  });
});
