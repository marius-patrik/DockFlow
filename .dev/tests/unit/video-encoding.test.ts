import { describe, expect, test } from 'bun:test';
import { buildConvertArgs } from '../../../packages/client/src/lib/build-convert-args';
import { buildEncodingArgs } from '../../../packages/client/src/lib/build-encoding-args';
import { profileById } from '../../../packages/client/src/lib/profile-by-id';
import { validateEncodingOptions } from '../../../packages/client/src/lib/validate-encoding-options';
import { MUXERS, VIDEO_ENCODERS } from '../../../packages/client/src/lib/video-encoding';

describe('video encoding matrix §35', () => {
  test('catalogue covers named muxers and encoders', () => {
    expect(MUXERS.map((m) => m.label)).toEqual([
      'MP4',
      'MKV',
      'WebM',
      'MPEG-TS',
      'MPEG-PS',
      'Ogg',
      'AVI',
      'FLV',
      'WAV',
      'Raw elementary stream',
    ]);
    expect(VIDEO_ENCODERS.map((e) => e.ffmpeg)).toEqual([
      'libx264',
      'libx265',
      'libsvtav1',
      'libvpx-vp9',
      'libvpx',
      'mpeg4',
      'mpeg2video',
      'mjpeg',
      'prores_ks',
    ]);
    expect(VIDEO_ENCODERS.slice(0, 3).map((enc) => [enc.id, enc.presets])).toEqual([
      [
        'x264',
        [
          'ultrafast',
          'superfast',
          'veryfast',
          'faster',
          'fast',
          'medium',
          'slow',
          'slower',
          'veryslow',
          'placebo',
        ],
      ],
      [
        'x265',
        [
          'ultrafast',
          'superfast',
          'veryfast',
          'faster',
          'fast',
          'medium',
          'slow',
          'slower',
          'veryslow',
          'placebo',
        ],
      ],
      ['svt-av1', ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13']],
    ]);
  });
  test('CBR shaping + GOP/B-frames/tune/profile/level', () => {
    const args = buildEncodingArgs({
      videoCodec: 'libx264',
      crf: null,
      videoBitrateKbps: 4000,
      options: {
        rateControl: 'cbr',
        gopFrames: 60,
        bFrames: 3,
        tune: 'film',
        encoderProfile: 'high',
        encoderLevel: '4.1',
      },
    }).join(' ');
    expect(args).toContain('-minrate 4000k -maxrate 4000k -bufsize 8000k');
    expect(args).toContain('nal-hrd=cbr');
    expect(args).toContain('-g 60');
    expect(args).toContain('-bf 3 -tune film -profile:v high -level 4.1');
  });
  test('CRF with maxrate cap defaults bufsize 2x', () => {
    const args = buildConvertArgs({
      inputPath: 'a.mkv',
      outputPath: 'b.mp4',
      profile: profileById('mp4-h264')!,
      options: { maxrateKbps: 5000 },
    }).join(' ');
    expect(args).toContain('-crf 20');
    expect(args).toContain('-maxrate 5000k -bufsize 10000k');
  });
  test('fragmented MP4 replaces faststart; raw carries video only', () => {
    const frag = buildConvertArgs({
      inputPath: 'a',
      outputPath: 'b.mp4',
      profile: profileById('mp4-h264')!,
      options: { fragmentedMp4: true },
    }).join(' ');
    expect(frag).toContain('+frag_keyframe+empty_moov+default_base_moof');
    expect(frag.match(/\+\w+/g)).toEqual(['+frag_keyframe', '+empty_moov', '+default_base_moof']);
    const raw = buildConvertArgs({
      inputPath: 'a.mkv',
      outputPath: 'b.h264',
      profile: profileById('raw-h264')!,
      options: { subtitleStream: 2 },
    }).join(' ');
    expect(raw).toContain('-an');
    expect(raw).toContain('-f h264');
    expect(raw.match(/map_metadata|mov_text/g) ?? []).toEqual([]);
  });
  test('validation states why', () => {
    const bad = validateEncodingOptions({
      videoCodec: 'libvpx-vp9',
      container: 'mkv',
      crf: 31,
      videoBitrateKbps: null,
      preset: 'medium',
      options: { tune: 'film', bFrames: 2, fragmentedMp4: true },
    });
    expect(bad.ok).toBe(false);
    expect(bad.errors.join(' ')).toContain('no tune');
    expect(bad.errors.join(' ')).toContain('no B-frames');
    expect(bad.errors.join(' ')).toContain('Fragmented MP4');
    const cbrNoBitrate = validateEncodingOptions({
      videoCodec: 'libx264',
      container: 'mp4',
      crf: null,
      videoBitrateKbps: null,
      preset: 'medium',
      options: { rateControl: 'cbr' },
    });
    expect(cbrNoBitrate.errors.join(' ')).toContain('needs a video bitrate');
    const good = validateEncodingOptions({
      videoCodec: 'libx265',
      container: 'mkv',
      crf: 24,
      videoBitrateKbps: null,
      preset: 'slow',
      options: { tune: 'grain', encoderProfile: 'main10', gopFrames: 120 },
    });
    expect(good.ok).toBe(true);
  });
});
