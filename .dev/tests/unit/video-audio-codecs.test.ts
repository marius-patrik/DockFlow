import { describe, expect, test } from 'bun:test';
import { audioCodecPlan } from '../../../packages/client/src/lib/audio-codec-plan';
import { audioCodecsCatalogue } from '../../../packages/client/src/lib/audio-codecs-catalogue';
import { channelLayoutPlan } from '../../../packages/client/src/lib/channel-layout-plan';
import { classifyAudioCodec } from '../../../packages/client/src/lib/classify-audio-codec';
import { externalAudioPlan } from '../../../packages/client/src/lib/external-audio-plan';
import { formatAudioTrackLabel } from '../../../packages/client/src/lib/format-audio-track-label';
import { replayGainPlan } from '../../../packages/client/src/lib/replay-gain-plan';
import { sampleFmtFacts } from '../../../packages/client/src/lib/sample-fmt-facts';
import { selectAudioTrack } from '../../../packages/client/src/lib/select-audio-track';
import { AUDIO_CODECS } from '../../../packages/client/src/lib/video-audio-codecs';

describe('audio codecs & tracks (slice 39, §4)', () => {
  test('catalogue covers every §4 codec family', () => {
    const { total, playable, partial, statusOnly, clientCommon, lossless } = audioCodecsCatalogue();
    expect(total).toBe(18);
    expect(playable + partial + statusOnly).toBe(total);
    expect(clientCommon).toBeGreaterThan(0);
    expect(lossless).toBeGreaterThan(0);
    const probeNames = new Set(AUDIO_CODECS.flatMap((c) => c.probeNames));
    for (const name of [
      'aac',
      'mp3',
      'mp2',
      'opus',
      'vorbis',
      'flac',
      'alac',
      'ac3',
      'eac3',
      'dts',
      'truehd',
      'mlp',
      'pcm_s24le',
      'pcm_f32le',
      'pcm_alaw',
      'adpcm_ima_wav',
      'wmav2',
      'wmapro',
      'cook',
      'amrnb',
      'amrwb',
      'gsm',
      'speex',
    ]) {
      expect(probeNames.has(name)).toBe(true);
    }
    for (const codec of AUDIO_CODECS) {
      expect(codec.profiles.length).toBeGreaterThan(0);
      expect(codec.transcodeTarget.length).toBeGreaterThan(0);
      expect(codec.note.length).toBeGreaterThan(0);
    }
  });

  test('classification: HE-AAC profiles, sample formats, unknown never refused', () => {
    expect(classifyAudioCodec({ codecName: 'aac', profile: 'HE-AAC v2' }).heAac).toBe('v2');
    expect(classifyAudioCodec({ codecName: 'aac', profile: 'HE-AAC' }).heAac).toBe('v1');
    expect(classifyAudioCodec({ codecName: 'aac', profile: 'LC' }).heAac).toBeNull();
    expect(sampleFmtFacts('s16p')).toEqual({ bitDepth: 16, float: false, planar: true });
    expect(sampleFmtFacts('fltp')).toEqual({ bitDepth: 32, float: true, planar: true });
    expect(sampleFmtFacts('dbl')).toEqual({ bitDepth: 64, float: true, planar: false });
    expect(sampleFmtFacts('u8')).toEqual({ bitDepth: 8, float: false, planar: false });
    expect(sampleFmtFacts(null).bitDepth).toBeNull();
    const unknown = classifyAudioCodec({ codecName: 'xyz123' });
    expect(unknown.codec).toBeNull();
    expect(unknown.note).toContain('attempts a transcode');
  });

  test('plan: direct only when probed, DTS/TrueHD transcode with object status', () => {
    expect(audioCodecPlan({ codecName: 'aac', channels: 2, clientDirect: true }).action).toBe(
      'direct',
    );
    expect(audioCodecPlan({ codecName: 'aac', channels: 2 }).action).toBe('transcode');
    const dts = audioCodecPlan({ codecName: 'dts', channels: 6, clientDirect: true });
    expect(dts.action).toBe('transcode');
    expect(dts.warnings.join(' ')).toContain('DTS:X');
    expect(dts.passthrough).toContain('no HDMI/ARC bitstream path');
    const truehd = audioCodecPlan({ codecName: 'truehd', channels: 8, sampleFmt: 's24' });
    expect(truehd.action).toBe('transcode');
    expect(truehd.reasons.join(' ')).toContain('lossless');
    expect(truehd.reasons.join(' ')).toContain('24-bit');
    expect(audioCodecPlan({ codecName: 'xyz123' }).action).toBe('transcode');
    expect(audioCodecPlan({}).action).toBe('probe');
    expect(audioCodecPlan({ codecName: 'aac', disabled: true }).action).toBe('disabled');
  });

  test('plan: sample-rate extremes stated (telephony + hi-res)', () => {
    expect(audioCodecPlan({ codecName: 'amrnb', sampleRate: 8000 }).reasons.join(' ')).toContain(
      'upsampled',
    );
    expect(audioCodecPlan({ codecName: 'flac', sampleRate: 192_000 }).reasons.join(' ')).toContain(
      '192 kHz',
    );
  });

  test('channel layouts mono→7.1 and stereo/mono downmix coefficients', () => {
    expect(channelLayoutPlan({ channels: 1 }).label).toBe('mono');
    expect(channelLayoutPlan({ channels: 2 }).label).toBe('stereo');
    expect(channelLayoutPlan({ channels: 6 }).label).toBe('5.1');
    expect(channelLayoutPlan({ channels: 8 }).label).toBe('7.1');
    const down = channelLayoutPlan({ channels: 6, outputChannels: 2 });
    expect(down.downmix).toBe(true);
    expect(down.coefficients).toContain('0.707·C');
    expect(channelLayoutPlan({ channels: 6, outputChannels: 1 }).coefficients).toContain('mono =');
    const up = channelLayoutPlan({ channels: 1, outputChannels: 2 });
    expect(up.downmix).toBe(false);
    expect(up.note).toContain('no fake upmix');
    expect(channelLayoutPlan({}).label).toBe('unknown');
  });

  test('track labels from container metadata', () => {
    expect(
      formatAudioTrackLabel({
        index: 1,
        codec: 'eac3',
        language: 'en',
        title: 'English 5.1',
        channels: 6,
      }),
    ).toBe('en — English 5.1 · E-AC-3 (Dolby Digital Plus) · 5.1');
    expect(formatAudioTrackLabel({ index: 2, codec: 'aac', channels: 2 })).toBe(
      'und — AAC · stereo',
    );
  });

  test('selection rules: language order, default tie-break, disable, empty', () => {
    const tracks = [
      { index: 1, codec: 'eac3', language: 'en', channels: 6, isDefault: true },
      { index: 2, codec: 'aac', language: 'cs', channels: 2 },
      { index: 3, codec: 'aac', language: 'en', channels: 2 },
    ];
    expect(selectAudioTrack(tracks, { languages: ['cs', 'en'] }).index).toBe(2);
    expect(selectAudioTrack(tracks, { languages: ['en'] }).index).toBe(1);
    expect(selectAudioTrack(tracks, { languages: ['de'] }).index).toBe(1);
    expect(selectAudioTrack(tracks).reason).toContain('container default');
    expect(selectAudioTrack(tracks, { disabled: true })).toMatchObject({
      index: null,
      disabled: true,
    });
    expect(selectAudioTrack([]).index).toBeNull();
    const noDefault = selectAudioTrack([{ index: 5, codec: 'mp3' }]);
    expect(noDefault.index).toBe(5);
    expect(noDefault.reason).toContain('first track');
  });

  test('external audio delay clamp + ffmpeg filter', () => {
    expect(externalAudioPlan({ delayMs: 0 }).filter).toBeNull();
    expect(externalAudioPlan({ delayMs: 250 }).filter).toBe('adelay=250:all=1');
    expect(externalAudioPlan({ delayMs: -500 }).filter).toContain('atrim=start=0.500');
    const clamped = externalAudioPlan({ delayMs: 999_999 });
    expect(clamped.delayMs).toBe(60_000);
    expect(clamped.clamped).toBe(true);
  });

  test('ReplayGain track/album with peak cap', () => {
    expect(replayGainPlan({ mode: 'off' }).appliedDb).toBe(0);
    expect(replayGainPlan({ mode: 'track', trackGainDb: -6.5, trackPeak: 0.5 }).appliedDb).toBe(
      -6.5,
    );
    const capped = replayGainPlan({ mode: 'album', albumGainDb: 8, albumPeak: 0.9 });
    expect(capped.peakCapped).toBe(true);
    expect(capped.appliedDb).toBeLessThan(1);
    expect(replayGainPlan({ mode: 'track' }).note).toContain('No track ReplayGain tag');
    expect(
      replayGainPlan({ mode: 'track', trackGainDb: 8, trackPeak: 0.9, preventClipping: false })
        .appliedDb,
    ).toBe(8);
  });
});
