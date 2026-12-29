import { describe, expect, test } from 'bun:test';
import { audioDelayFilter } from '../../../packages/server/src/video/audio-delay-filter';
import { capabilitiesInput } from '../../../packages/server/src/video/capabilities-input';
import { decidePipeline } from '../../../packages/server/src/video/decide-pipeline';
import { filterChain } from '../../../packages/server/src/video/filter-chain';
import { isBitmapSubtitle } from '../../../packages/server/src/video/is-bitmap-subtitle';
import { ladderFor } from '../../../packages/server/src/video/ladder-for';
import { parseFrameRate } from '../../../packages/server/src/video/parse-frame-rate';
import {
  DEFAULT_VIDEO_OPTIONS,
  type VideoProbe,
} from '../../../packages/server/src/video/video-types';

const probe: VideoProbe = {
  container: 'mov,mp4',
  extension: '.mp4',
  durationSec: 60,
  bitrate: null,
  streams: [
    {
      index: 0,
      kind: 'video',
      codec: 'h264',
      profile: null,
      level: null,
      width: 1280,
      height: 720,
      fps: 30,
      pixFmt: null,
      bitDepth: null,
      colorSpace: null,
      colorTransfer: null,
      colorPrimaries: null,
      channels: null,
      channelLayout: null,
      sampleRate: null,
      bitrate: null,
      language: null,
      title: null,
      isDefault: true,
      isForced: false,
      attachedPic: false,
      filename: null,
      mimetype: null,
    },
    {
      index: 1,
      kind: 'audio',
      codec: 'aac',
      profile: null,
      level: null,
      width: null,
      height: null,
      fps: null,
      pixFmt: null,
      bitDepth: null,
      colorSpace: null,
      colorTransfer: null,
      colorPrimaries: null,
      channels: 2,
      channelLayout: 'stereo',
      sampleRate: 48000,
      bitrate: null,
      language: null,
      title: null,
      isDefault: true,
      isForced: false,
      attachedPic: false,
      filename: null,
      mimetype: null,
    },
  ],
  chapters: [],
  tags: {},
};

describe('video server helpers (split from video.ts)', () => {
  test('ladder caps at source height and keeps even widths', () => {
    const ladder = ladderFor(probe, null);
    expect(ladder[0]).toMatchObject({ id: 'v0', height: 720, width: 1280 });
    expect(ladder.every((r) => r.width % 2 === 0)).toBe(true);
    expect(ladderFor(probe, 360)[0]?.height).toBe(360);
  });

  test('filter chain and audio delay', () => {
    expect(filterChain(DEFAULT_VIDEO_OPTIONS, null)).toBe('format=yuv420p');
    expect(audioDelayFilter(0)).toBeNull();
    expect(audioDelayFilter(250)).toBe('adelay=250:all=1');
    expect(audioDelayFilter(-500)).toContain('atrim=start=0.500');
  });

  test('pipeline decision matrix basics', () => {
    const caps = capabilitiesInput.parse({});
    expect(decidePipeline(probe, caps).kind).toBe('direct');
    expect(decidePipeline({ ...probe, extension: '.mkv' }, caps).kind).toBe('remux');
    expect(decidePipeline(probe, caps, { ...DEFAULT_VIDEO_OPTIONS, burnSubtitle: 2 }).kind).toBe(
      'burn-in',
    );
  });

  test('frame rate parsing and bitmap subtitles', () => {
    expect(parseFrameRate('30000/1001')).toBe(29.97);
    expect(parseFrameRate('0/0')).toBeNull();
    expect(parseFrameRate(undefined)).toBeNull();
    expect(isBitmapSubtitle('hdmv_pgs_subtitle')).toBe(true);
    expect(isBitmapSubtitle('ass')).toBe(false);
  });
});
