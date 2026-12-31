import { describe, expect, test } from 'bun:test';
import {
  AUDIO_FILE_EXTENSIONS,
  AUDIO_FILE_PATTERN,
  AUDIO_FORMATS,
  isLosslessFormat,
  NATIVE_AUDIO_PATTERN,
  TAG_WRITEBACK_EXTENSIONS,
  TRANSCODE_PROFILES,
} from '@dockflow/lib/music-formats';
import { adaptiveProfile } from '../../../packages/client/src/lib/adaptive-profile';
import { channelLayout } from '../../../packages/client/src/lib/channel-layout';
import { classifyAudioFormat } from '../../../packages/client/src/lib/classify-audio-format';
import { parseCueSheet } from '../../../packages/client/src/lib/music-formats-parse-cue-sheet';
import { normaliseChapters } from '../../../packages/client/src/lib/normalise-chapters';
import { qualityBadge } from '../../../packages/client/src/lib/quality-badge';
import { transcodePlan } from '../../../packages/client/src/lib/transcode-plan';

describe('music formats catalogue', () => {
  test('covers the parity formats with routes', () => {
    const ids = AUDIO_FORMATS.map((format) => format.id);
    for (const id of [
      'mp3',
      'aac',
      'alac',
      'flac',
      'wav',
      'aiff',
      'vorbis',
      'opus',
      'webm',
      'wma',
      'ape',
      'musepack',
      'wavpack',
      'tak',
      'tta',
      'dsd',
      'midi',
      'tracker',
      'cue',
    ]) {
      expect(ids).toContain(id);
    }
    expect(new Set(ids).size).toBe(ids.length);
    expect(AUDIO_FORMATS.find((format) => format.id === 'wma')?.route).toBe('transcode');
    expect(AUDIO_FORMATS.find((format) => format.id === 'midi')?.route).toBe('render');
  });

  test('classifies by codec first, then extension, then stored format', () => {
    expect(classifyAudioFormat({ codec: 'alac', fileName: 'song.m4a' })?.id).toBe('alac');
    expect(classifyAudioFormat({ codec: 'aac', fileName: 'song.m4a' })?.id).toBe('aac');
    expect(classifyAudioFormat({ fileName: 'Album.FLAC' })?.id).toBe('flac');
    expect(classifyAudioFormat({ format: 'dsf' })?.id).toBe('dsd');
    expect(classifyAudioFormat({ format: 'mp3' })?.id).toBe('mp3');
    expect(classifyAudioFormat({ format: 'nonsense', fileName: 'x.xyz' })).toBeNull();
    expect(classifyAudioFormat({})).toBeNull();
  });

  test('quality badges: hi-res, lossless, lossy, unknown', () => {
    const hiRes = qualityBadge({ formatId: 'flac', bitDepth: 24, sampleRateHz: 192000 });
    expect(hiRes.kind).toBe('hi-res-lossless');
    expect(hiRes.label).toContain('24-bit');
    expect(hiRes.label).toContain('192 kHz');
    expect(qualityBadge({ formatId: 'flac', bitDepth: 16, sampleRateHz: 44100 }).kind).toBe(
      'lossless',
    );
    expect(qualityBadge({ formatId: 'alac', sampleRateHz: 96000 }).hiRes).toBe(true);
    expect(qualityBadge({ formatId: 'mp3', bitrateKbps: 320 }).label).toBe('MP3 320 kbps');
    expect(qualityBadge({ formatId: null }).kind).toBe('unknown');
  });
});

describe('transcode profiles + adaptive quality', () => {
  test('original plus opus/aac/mp3 at five bitrates', () => {
    expect(TRANSCODE_PROFILES).toHaveLength(16);
    const plan = transcodePlan('opus-192', { durationMs: 180_000, lossless: true });
    expect(plan?.ffmpegArgs).toEqual(['-vn', '-c:a', 'libopus', '-b:a', '192k']);
    expect(plan?.estimatedBytes).toBe(Math.round(((192 * 1000) / 8) * 180));
    expect(plan?.warning).toBeNull();
  });

  test('warns when upscaling a lossy source', () => {
    const plan = transcodePlan('mp3-320', { bitrateKbps: 128, lossless: false });
    expect(plan?.warning).toContain('128 kbps');
    expect(transcodePlan('original', {})?.ffmpegArgs).toEqual(['-c:a', 'copy']);
    expect(transcodePlan('bogus', {})).toBeNull();
  });

  test('adaptive choice by connection', () => {
    expect(adaptiveProfile({ saveData: true }).profileId).toBe('opus-96');
    expect(adaptiveProfile({ effectiveType: '2g' }).profileId).toBe('opus-96');
    expect(adaptiveProfile({ effectiveType: '3g' }).profileId).toBe('opus-128');
    expect(adaptiveProfile({ effectiveType: '4g', downlinkMbps: 1 }).profileId).toBe('opus-192');
    expect(adaptiveProfile({ effectiveType: '4g', downlinkMbps: 50 }).profileId).toBe('original');
    expect(
      adaptiveProfile({ effectiveType: '4g', downlinkMbps: 50, preferred: 'flac-9' }).profileId,
    ).toBe('original');
  });
});

describe('cue sheets, chapters, channels', () => {
  test('parses virtual tracks with pregap boundary', () => {
    const sheet = parseCueSheet(
      [
        'PERFORMER "Yzomandias"',
        'TITLE "Album"',
        'FILE "album.flac" WAVE',
        '  TRACK 01 AUDIO',
        '    TITLE "First"',
        '    INDEX 01 00:00:00',
        '  TRACK 02 AUDIO',
        '    TITLE "Second"',
        '    INDEX 00 03:28:00',
        '    INDEX 01 03:30:00',
        '  TRACK 03 AUDIO',
        '    INDEX 01 07:00:37',
      ].join('\n'),
    );
    expect(sheet.album).toBe('Album');
    expect(sheet.file).toBe('album.flac');
    expect(sheet.tracks).toHaveLength(3);
    expect(sheet.tracks[0]?.endMs).toBe(208_000);
    expect(sheet.tracks[1]?.startMs).toBe(210_000);
    expect(sheet.tracks[1]?.performer).toBe('Yzomandias');
    expect(sheet.tracks[2]?.title).toBe('Track 3');
    expect(sheet.tracks[2]?.startMs).toBe(420_493);
    expect(sheet.tracks[2]?.endMs).toBeNull();
  });

  test('normalises ffprobe chapters, drops junk', () => {
    const chapters = normaliseChapters([
      { start_time: '60.5', end_time: '120', tags: { title: 'Part 2' } },
      { start_time: '0', end_time: '60.5', tags: {} },
      { start_time: 'junk' },
      null,
    ]);
    expect(chapters).toEqual([
      { title: 'Chapter 1', startMs: 0, endMs: 60_500 },
      { title: 'Part 2', startMs: 60_500, endMs: 120_000 },
    ]);
    expect(normaliseChapters('nope')).toEqual([]);
  });

  test('channel layouts and downmix decision', () => {
    expect(channelLayout(2)).toEqual({ label: 'Stereo', downmixToStereo: false });
    expect(channelLayout(6)).toEqual({ label: '5.1', downmixToStereo: true });
    expect(channelLayout(8).label).toBe('7.1');
    expect(channelLayout(null).downmixToStereo).toBe(false);
  });
});

describe('derived audio projections (#1730)', () => {
  test('extension lists derive from the catalogue, drift corrected', () => {
    // Previously missing from scan/ingest lists:
    for (const ext of ['tak', 'shn', 'mka', 'wave', 'm4b', 'mpc', 'tta', 'dsf']) {
      expect(AUDIO_FILE_EXTENSIONS).toContain(ext);
    }
    // Exact derived set: video containers / sidecars / render-only
    // formats (mp4, asf, cue, mid, mod) never ingest.
    expect([...AUDIO_FILE_EXTENSIONS].sort()).toEqual(
      [
        'aac',
        'aif',
        'aiff',
        'ape',
        'dff',
        'dsf',
        'flac',
        'm4a',
        'm4b',
        'mka',
        'mp+',
        'mp3',
        'mpc',
        'mpp',
        'oga',
        'ogg',
        'opus',
        'shn',
        'tak',
        'tta',
        'wav',
        'wave',
        'webm',
        'wma',
        'wv',
      ].sort(),
    );
    // Tag write-back is the catalogue tagWriteback projection:
    expect(TAG_WRITEBACK_EXTENSIONS).toContain('mp4');
    expect(TAG_WRITEBACK_EXTENSIONS).toContain('mka');
    expect(TAG_WRITEBACK_EXTENSIONS.filter((ext) => ext === 'tak' || ext === 'shn')).toEqual([]);
  });

  test('patterns and lossless check share the catalogue definition', () => {
    expect(AUDIO_FILE_PATTERN.test('https://x.test/song.TAK?dl=1')).toBe(true);
    expect(AUDIO_FILE_PATTERN.test('https://x.test/movie.mp4')).toBe(false);
    expect(NATIVE_AUDIO_PATTERN.test('album/song.webm')).toBe(true);
    expect(NATIVE_AUDIO_PATTERN.test('album/song.wma')).toBe(false);
    // Lossless sets previously disagreed on tta/dsd/tak/shn:
    for (const format of ['flac', 'ALAC', '.wv', 'tta', 'dsd', 'dsf', 'tak', 'shn', 'aif']) {
      expect(isLosslessFormat(format)).toBe(true);
    }
    for (const format of ['mp3', 'opus', 'cue', 'nonsense', '', null, undefined]) {
      expect(isLosslessFormat(format)).toBe(false);
    }
  });
});
