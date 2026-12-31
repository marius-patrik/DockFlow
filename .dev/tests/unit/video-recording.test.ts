import { describe, expect, test } from 'bun:test';
import { buildConvertArgs } from '../../../packages/client/src/lib/build-convert-args';
import { buildOverlayFilterComplex } from '../../../packages/client/src/lib/build-overlay-filter-complex';
import { clampBehindLive } from '../../../packages/client/src/lib/clamp-behind-live';
import { describeTimeshiftBuffer } from '../../../packages/client/src/lib/describe-timeshift-buffer';
import { estimateConvertBytes } from '../../../packages/client/src/lib/estimate-convert-bytes';
import { logoOverlayXY } from '../../../packages/client/src/lib/logo-overlay-xy';
import { normalizeTimeshiftConfig } from '../../../packages/client/src/lib/normalize-timeshift-config';
import { profileById } from '../../../packages/client/src/lib/profile-by-id';
import { recordingFileStem } from '../../../packages/client/src/lib/recording-file-stem';
import { timeshiftBufferStats } from '../../../packages/client/src/lib/timeshift-buffer-stats';
import { timeshiftExportSegments } from '../../../packages/client/src/lib/timeshift-export-segments';
import { timeshiftSegmentWrap } from '../../../packages/client/src/lib/timeshift-segment-wrap';
import { validateCustomProfile } from '../../../packages/client/src/lib/validate-custom-profile';

const segments = Array.from({ length: 10 }, (_, i) => ({
  name: `seg-${String(i).padStart(5, '0')}.ts`,
  startSec: i * 4,
  durationSec: 4,
  sizeBytes: 1_000_000,
}));

describe('timeshift buffer', () => {
  test('config clamps and wrap covers window plus in-flight', () => {
    expect(normalizeTimeshiftConfig({})).toEqual({ windowSec: 1800, segmentSec: 4 });
    expect(normalizeTimeshiftConfig({ windowSec: 10, segmentSec: 99 })).toEqual({
      windowSec: 60,
      segmentSec: 10,
    });
    expect(timeshiftSegmentWrap({ windowSec: 60, segmentSec: 4 })).toBe(16);
  });
  test('stats, behind-live clamp and export range', () => {
    const stats = timeshiftBufferStats(segments);
    expect(stats.bufferedSec).toBe(40);
    expect(clampBehindLive(999, stats)).toBe(40);
    expect(clampBehindLive(-5, stats)).toBe(0);
    expect(clampBehindLive(10, timeshiftBufferStats([]))).toBeNull();
    expect(timeshiftExportSegments(segments, 10).map((s) => s.name)).toEqual([
      'seg-00007.ts',
      'seg-00008.ts',
      'seg-00009.ts',
    ]);
    expect(describeTimeshiftBuffer(stats)).toContain('0:40 buffered');
  });
});

describe('recording pattern', () => {
  test('expands tokens into a safe stem', () => {
    const stem = recordingFileStem({
      pattern: '{title}-{date}-{time}',
      title: 'News / Live',
      now: new Date(2026, 11, 27, 20, 5, 9),
    });
    expect(stem).toBe('News - Live-20261227-200509');
    expect(recordingFileStem({ pattern: '', title: 'x' })).toContain('x-');
  });
});

describe('custom profile validation', () => {
  const base = {
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    faststart: false,
  };
  test('container/codec matrix', () => {
    expect(
      validateCustomProfile({
        ...base,
        container: 'webm',
        videoCodec: 'libx264',
        audioCodec: 'aac',
      }).ok,
    ).toBe(false);
    expect(
      validateCustomProfile({
        ...base,
        container: 'webm',
        videoCodec: 'libvpx-vp9',
        audioCodec: 'libopus',
        crf: 31,
      }).ok,
    ).toBe(true);
    expect(
      validateCustomProfile({
        ...base,
        container: 'mp3',
        videoCodec: 'libx264',
        audioCodec: 'libmp3lame',
      }).errors[0],
    ).toContain('audio-only');
    expect(
      validateCustomProfile({ ...base, container: 'mkv', videoCodec: null, audioCodec: null }).ok,
    ).toBe(false);
  });
  test('warnings for copy+crf and faststart; size estimate', () => {
    const result = validateCustomProfile({
      ...base,
      container: 'mkv',
      videoCodec: 'copy',
      audioCodec: 'copy',
      crf: 20,
      faststart: true,
    });
    expect(result.warnings.length).toBe(2);
    const bytes = estimateConvertBytes({
      profile: {
        videoCodec: 'libx264',
        videoBitrateKbps: 8000,
        audioBitrateKbps: 192,
        crf: null,
        maxHeight: null,
      },
      durationSec: 60,
    });
    expect(bytes).toBe(Math.round(((8000 + 192) * 1000 * 60) / 8));
    expect(
      estimateConvertBytes({
        profile: {
          videoCodec: 'copy',
          videoBitrateKbps: null,
          audioBitrateKbps: null,
          crf: null,
          maxHeight: null,
        },
        durationSec: 60,
      }),
    ).toBeNull();
  });
});

describe('logo + bitmap burn-in overlays', () => {
  test('positions and filter graph order', () => {
    expect(logoOverlayXY('bottom-right')).toEqual({ x: 'W-w-16', y: 'H-h-16' });
    const graph = buildOverlayFilterComplex({
      baseFilters: ['scale=-2:720'],
      bitmapSubtitleStream: 3,
      logo: { position: 'top-left', opacity: 0.5, scalePct: 20 },
    });
    expect(graph).toContain('[0:v]scale=-2:720[base]');
    expect(graph).toContain('[base][0:3]overlay=');
    expect(graph).toContain('colorchannelmixer=aa=0.50');
    expect(graph).toContain('[vout]');
  });
  test('buildConvertArgs wires logo input and bitmap overlay', () => {
    const args = buildConvertArgs({
      inputPath: '/in.mkv',
      outputPath: '/out.mp4',
      profile: profileById('mp4-h264')!,
      options: {
        burnBitmapSubtitle: 2,
        logo: { path: '/logo.png', position: 'bottom-right', opacity: 0.85, scalePct: 18 },
      },
    });
    expect(args).toContain('-loop');
    expect(args).toContain('/logo.png');
    expect(args).toContain('-filter_complex');
    expect(args).toContain('[vout]');
    expect(args.join(' ')).toContain('[0:2]overlay');
    expect(args.filter((a) => a === '-vf' || a === '-filter_complex')).toEqual(['-filter_complex']);
  });
});
