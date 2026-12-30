import { describe, expect, test } from 'bun:test';
import { audioFilterChain } from '../../../packages/client/src/lib/audio-filter-chain';
import { audioOutputChannels } from '../../../packages/client/src/lib/audio-output-channels';
import { effectiveCompressor } from '../../../packages/client/src/lib/effective-compressor';
import { effectiveEqBands } from '../../../packages/client/src/lib/effective-eq-bands';
import { fadeInFactor } from '../../../packages/client/src/lib/fade-in-factor';
import { fadeOutFactor } from '../../../packages/client/src/lib/fade-out-factor';
import { isDefaultAudioEffects } from '../../../packages/client/src/lib/is-default-audio-effects';
import { normalizeAudioEffects } from '../../../packages/client/src/lib/normalize-audio-effects';
import { parseAudioClientPrefs } from '../../../packages/client/src/lib/parse-audio-client-prefs';
import { parseAudioPrefs } from '../../../packages/client/src/lib/parse-audio-prefs';
import { parseReplayGain } from '../../../packages/client/src/lib/parse-replay-gain';
import { replayGainDbFor } from '../../../packages/client/src/lib/replay-gain-db-for';
import { replayGainTagsFor } from '../../../packages/client/src/lib/replay-gain-tags-for';
import { resolveAudioPrefs } from '../../../packages/client/src/lib/resolve-audio-prefs';
import { spectrumBars } from '../../../packages/client/src/lib/spectrum-bars';
import { storeAudioPrefs } from '../../../packages/client/src/lib/store-audio-prefs';
import { DEFAULT_AUDIO_EFFECTS } from '../../../packages/client/src/lib/video-audio';
import { vuLevel } from '../../../packages/client/src/lib/vu-level';

describe('video audio effects state', () => {
  test('defaults are a no-op chain', () => {
    expect(isDefaultAudioEffects(DEFAULT_AUDIO_EFFECTS)).toBe(true);
    expect(audioFilterChain(DEFAULT_AUDIO_EFFECTS, { channels: 2, replayGainDb: null })).toBeNull();
  });

  test('normalize clamps, repairs order and drops junk', () => {
    const state = normalizeAudioEffects({
      // biome-ignore lint/suspicious/noExplicitAny: junk input on purpose
      order: ['pitch', 'pitch', 'bogus'] as any,
      pitchSemitones: 99,
      eqBands: [100, -100],
      spatialMode: 'widen',
      stereoWidth: 9,
      resampleRate: 12345,
    });
    expect(state.order[0]).toBe('pitch');
    expect(state.order).toHaveLength(9);
    expect(new Set(state.order).size).toBe(9);
    expect(state.pitchSemitones).toBe(12);
    expect(state.eqBands[0]).toBe(20);
    expect(state.eqBands[1]).toBe(-20);
    expect(state.eqBands).toHaveLength(10);
    expect(state.stereoWidth).toBe(2.5);
    expect(state.resampleRate).toBe(0);
  });

  test('named EQ/compressor presets win over custom fields', () => {
    const rock = normalizeAudioEffects({ eqPreset: 'rock', eqBands: [1, 1, 1] });
    expect(effectiveEqBands(rock)[0]).toBe(4);
    const custom = normalizeAudioEffects({ eqPreset: 'custom', eqBands: [1, 2, 3] });
    expect(effectiveEqBands(custom).slice(0, 3)).toEqual([1, 2, 3]);
    const night = normalizeAudioEffects({ compressorPreset: 'night', compRatio: 2 });
    expect(effectiveCompressor(night).ratio).toBe(8);
  });

  test('chain honours order, bypass and resample-last', () => {
    const state = normalizeAudioEffects({
      order: [
        'pitch',
        'eq',
        'normalize',
        'replaygain',
        'compressor',
        'dialogue',
        'spatial',
        'karaoke',
      ],
      normalizeEnabled: true,
      normalizeTargetLufs: -16,
      eqEnabled: true,
      eqPreset: 'bass',
      preampDb: -3,
      pitchSemitones: 2,
      resampleRate: 44100,
      resampleQuality: 'high',
    });
    const chain = audioFilterChain(state, { channels: 2, replayGainDb: null })!;
    expect(chain.indexOf('rubberband')).toBeLessThan(chain.indexOf('equalizer'));
    expect(chain).toContain('loudnorm=I=-16:TP=-1:LRA=11');
    expect(chain).toContain('volume=-3dB');
    expect(chain).toContain('equalizer=f=31:width_type=o:width=1:g=6');
    expect(
      chain.endsWith('aresample=44100:precision=28:dither_method=triangular_hp:cutoff=0.97'),
    ).toBe(true);
    expect(isDefaultAudioEffects(state)).toBe(false);
    const bypassed = { ...state, bypassAll: true };
    expect(audioFilterChain(bypassed, { channels: 2, replayGainDb: null })).toBeNull();
    expect(isDefaultAudioEffects(bypassed)).toBe(true);
  });

  test('spatial modes, karaoke, compressor and dialogue filters', () => {
    const chainFor = (patch: Parameters<typeof normalizeAudioEffects>[0], channels = 2) =>
      audioFilterChain(normalizeAudioEffects(patch), { channels, replayGainDb: null }) ?? '';
    expect(chainFor({ spatialMode: 'mono' })).toContain('aformat=channel_layouts=mono');
    expect(audioOutputChannels(normalizeAudioEffects({ spatialMode: 'mono' }))).toBe(1);
    expect(chainFor({ spatialMode: 'reverse' })).toContain('pan=stereo|c0=c1|c1=c0');
    expect(chainFor({ spatialMode: 'widen', stereoWidth: 2 })).toContain(
      'pan=stereo|c0=1.5*c0+-0.5*c1|c1=-0.5*c0+1.5*c1',
    );
    expect(chainFor({ spatialMode: 'crossfeed', crossfeedProfile: 'jmeier' })).toContain(
      'bs2b=profile=jmeier',
    );
    expect(chainFor({ spatialMode: 'binaural' })).toContain('bs2b=profile=jmeier');
    expect(chainFor({ karaokeEnabled: true, karaokeStrength: 0.8 })).toContain(
      'pan=stereo|c0=c0-0.8*c1|c1=c1-0.8*c0',
    );
    expect(chainFor({ compressorEnabled: true, compressorPreset: 'night' })).toContain(
      'acompressor=threshold=-26dB:ratio=8:attack=5:release=500,volume=6dB',
    );
    expect(chainFor({ dialogueEnabled: true }, 6)).toContain('pan=stereo|c0=0.6*c0+1.4*c2');
    expect(chainFor({ pitchSemitones: 12 })).toContain('rubberband=pitch=2:formant=preserved');
  });
});

describe('replaygain', () => {
  const tags = {
    REPLAYGAIN_TRACK_GAIN: '-6.50 dB',
    REPLAYGAIN_TRACK_PEAK: '0.500000',
    replaygain_album_gain: '-3.00 dB',
    replaygain_album_peak: '0.900000',
  };
  test('parse + mode selection + clipping prevention', () => {
    expect(parseReplayGain(tags).trackGainDb).toBe(-6.5);
    expect(replayGainDbFor(tags, 'off', true)).toBeNull();
    expect(replayGainDbFor(tags, 'track', true)).toBe(-6.5);
    expect(replayGainDbFor(tags, 'album', false)).toBe(-3);
    // Album peak 0.9 caps gain at -20*log10(0.9) ≈ 0.92 dB; -3 is under it.
    expect(replayGainDbFor(tags, 'album', true)).toBe(-3);
    const hot = { REPLAYGAIN_TRACK_GAIN: '+6.00 dB', REPLAYGAIN_TRACK_PEAK: '0.900000' };
    expect(replayGainDbFor(hot, 'track', true)).toBeCloseTo(0.92, 2);
    expect(replayGainDbFor(hot, 'track', false)).toBe(6);
    expect(replayGainDbFor({}, 'track', true)).toBeNull();
    // Album falls back to track tags.
    expect(replayGainDbFor({ REPLAYGAIN_TRACK_GAIN: '-2 dB' }, 'album', true)).toBe(-2);
  });

  test('tags from a loudness scan round-trip', () => {
    const written = replayGainTagsFor(-24, -3);
    expect(written.REPLAYGAIN_TRACK_GAIN).toBe('+6.00 dB');
    expect(Number(written.REPLAYGAIN_TRACK_PEAK)).toBeCloseTo(0.7079, 3);
    expect(parseReplayGain(written).trackGainDb).toBe(6);
  });

  test('replaygain stage enters the chain only with a tag', () => {
    const state = normalizeAudioEffects({ replayGainMode: 'track' });
    expect(audioFilterChain(state, { channels: 2, replayGainDb: null })).toBeNull();
    expect(audioFilterChain(state, { channels: 2, replayGainDb: -6.5 })).toBe('volume=-6.5dB');
  });
});

describe('audio prefs + client helpers', () => {
  test('global/per-file scope round-trip', () => {
    let prefs = parseAudioPrefs(null);
    prefs = { ...prefs, scope: 'per-file' };
    prefs = storeAudioPrefs(prefs, 'a.mkv', normalizeAudioEffects({ pitchSemitones: 3 }));
    expect(resolveAudioPrefs(prefs, 'a.mkv').pitchSemitones).toBe(3);
    expect(resolveAudioPrefs(prefs, 'b.mkv').pitchSemitones).toBe(0);
    const reparsed = parseAudioPrefs(JSON.stringify(prefs));
    expect(resolveAudioPrefs(reparsed, 'a.mkv').pitchSemitones).toBe(3);
    expect(parseAudioPrefs('junk').scope).toBe('global');
  });

  test('client prefs clamp + crossfade factors', () => {
    const prefs = parseAudioClientPrefs(
      JSON.stringify({ crossfadeSec: 99, visualisation: 'vu', outputDeviceId: 'abc' }),
    );
    expect(prefs.crossfadeSec).toBe(12);
    expect(prefs.visualisation).toBe('vu');
    expect(fadeOutFactor(10, 4)).toBe(1);
    expect(fadeOutFactor(1, 4)).toBeCloseTo(0.5);
    expect(fadeOutFactor(0, 4)).toBe(0);
    expect(fadeInFactor(1, 4)).toBeCloseTo(0.5);
    expect(fadeInFactor(9, 4)).toBe(1);
    expect(fadeInFactor(0, 0)).toBe(1);
  });

  test('spectrum bars + VU levels', () => {
    const freq = new Uint8Array(1024).fill(0);
    freq[8] = 255;
    freq[512] = 128;
    const bars = spectrumBars(freq, 16);
    expect(bars).toHaveLength(16);
    expect(Math.max(...bars)).toBe(1);
    const silence = vuLevel(new Uint8Array(256).fill(128));
    expect(silence.peakDb).toBe(-60);
    const loud = vuLevel(new Uint8Array(256).fill(255));
    expect(loud.peakDb).toBeGreaterThan(-1);
    expect(loud.rmsDb).toBeGreaterThan(-1);
  });
});
