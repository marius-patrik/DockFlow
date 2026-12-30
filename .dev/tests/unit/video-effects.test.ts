import { describe, expect, test } from 'bun:test';
import { audioFilterChain } from '../../../packages/client/src/lib/audio-filter-chain';
import { chainAdd } from '../../../packages/client/src/lib/chain-add';
import { chainCost } from '../../../packages/client/src/lib/chain-cost';
import { chainMove } from '../../../packages/client/src/lib/chain-move';
import { chainToggleBypass } from '../../../packages/client/src/lib/chain-toggle-bypass';
import { channelMatrixFilter } from '../../../packages/client/src/lib/channel-matrix-filter';
import { effectFilters } from '../../../packages/client/src/lib/effect-filters';
import { liveAdjustmentCssFilter } from '../../../packages/client/src/lib/live-adjustment-css-filter';
import { normaliseChain } from '../../../packages/client/src/lib/normalise-chain';
import { normalizeAudioEffects } from '../../../packages/client/src/lib/normalize-audio-effects';
import { normalizeEffects } from '../../../packages/client/src/lib/normalize-effects';
import { parseChainPreset } from '../../../packages/client/src/lib/parse-chain-preset';
import { searchVideoEffects } from '../../../packages/client/src/lib/search-video-effects';
import { serialiseChainPreset } from '../../../packages/client/src/lib/serialise-chain-preset';
import { splitPreviewPlan } from '../../../packages/client/src/lib/split-preview-plan';
import { thresholdFilter } from '../../../packages/client/src/lib/threshold-filter';
import { DEFAULT_AUDIO_EFFECTS } from '../../../packages/client/src/lib/video-audio';
import { DEFAULT_EFFECTS } from '../../../packages/client/src/lib/video-display';
import { VIDEO_CHAIN_PRESETS, VIDEO_EFFECTS } from '../../../packages/client/src/lib/video-effects';

describe('video effects (§34)', () => {
  test('catalogue covers named audio + video set, ids unique', () => {
    expect(new Set(VIDEO_EFFECTS.map((e) => e.id)).size).toBe(VIDEO_EFFECTS.length);
    for (const id of [
      'audio.eq',
      'audio.compressor',
      'audio.spatializer',
      'audio.pitch',
      'audio.karaoke',
      'audio.stereoMono',
      'audio.gain',
      'audio.normalisation',
      'audio.resampler',
      'audio.channelMatrix',
      'video.adjust',
      'video.grain',
      'video.water',
      'video.psychedelic',
      'video.kaleidoscope',
      'video.puzzle',
      'video.threshold',
      'video.chromaKey',
      'video.overlay',
      'video.deinterlace',
    ]) {
      expect(VIDEO_EFFECTS.some((e) => e.id === id)).toBe(true);
    }
    expect(searchVideoEffects('threshold').map((e) => e.id)).toContain('video.threshold');
    expect(searchVideoEffects('zzz')).toEqual([]);
  });

  test('chain add/move/bypass/remove, junk normalises', () => {
    let chain = chainAdd([], 'video.sepia');
    chain = chainAdd(chain, 'video.grain');
    chain = chainAdd(chain, 'video.sepia');
    chain = chainAdd(chain, 'nope.nope');
    expect(chain.map((e) => e.id)).toEqual(['video.sepia', 'video.grain']);
    chain = chainMove(chain, 'video.grain', -1);
    expect(chain.map((e) => e.id)).toEqual(['video.grain', 'video.sepia']);
    expect(chainMove(chain, 'video.grain', -1)).toEqual(chain);
    chain = chainToggleBypass(chain, 'video.sepia');
    expect(chain[1]?.bypassed).toBe(true);
    expect(normaliseChain([{ id: 'video.blur' }, 'video.blur', 42, null])).toEqual([
      { id: 'video.blur', bypassed: false },
    ]);
    expect(normaliseChain('junk')).toEqual([]);
  });

  test('presets round-trip, junk preset is null', () => {
    for (const preset of VIDEO_CHAIN_PRESETS) {
      expect(parseChainPreset(serialiseChainPreset(preset))).toEqual(preset);
    }
    expect(parseChainPreset('{oops')).toBeNull();
    expect(parseChainPreset(null)).toBeNull();
    expect(
      parseChainPreset('{"entries":[{"id":"video.blur","bypassed":true},{"id":"x"}]}'),
    ).toEqual({
      name: 'Preset',
      entries: [{ id: 'video.blur', bypassed: true }],
    });
  });

  test('cost scales with pixel rate, bypass excluded, verdicts', () => {
    const chain = [
      { id: 'video.water', bypassed: false },
      { id: 'video.blur', bypassed: true },
      { id: 'audio.eq', bypassed: false },
    ];
    const hd = chainCost(chain);
    expect(hd.activeCount).toBe(2);
    expect(hd.units).toBe(11);
    expect(hd.verdict).toBe('realtime');
    const uhd = chainCost(chain, { width: 3840, height: 2160, fps: 60 });
    expect(uhd.units).toBeGreaterThan(hd.units * 4);
    expect(uhd.verdict).toBe('heavy');
    expect(chainCost([]).units).toBe(0);
  });

  test('live adjustment css + split preview + threshold filter', () => {
    expect(liveAdjustmentCssFilter({})).toBeUndefined();
    expect(liveAdjustmentCssFilter({ brightness: 0.2, saturation: 1.6, hue: 30 })).toContain(
      'brightness(1.2)',
    );
    expect(liveAdjustmentCssFilter({ saturation: 1.6 })).toContain('saturate(1.6)');
    expect(liveAdjustmentCssFilter({ hue: 30 })).toContain('hue-rotate(30deg)');
    expect(splitPreviewPlan(150).percent).toBe(100);
    expect(splitPreviewPlan(-5).beforeClip).toBe('inset(0 100% 0 0)');
    expect(thresholdFilter(0)).toBeNull();
    expect(thresholdFilter(128)).toContain('gt(val,128)');
    expect(thresholdFilter(9999)).toContain('gt(val,254)');
  });

  test('threshold joins display effects state', () => {
    expect(normalizeEffects({ threshold: 300 }).threshold).toBe(254);
    expect(normalizeEffects({}).threshold).toBe(0);
    const filters = effectFilters({ ...DEFAULT_EFFECTS, threshold: 100 });
    expect(filters.some((f) => f.startsWith('lutyuv'))).toBe(true);
    expect(effectFilters(DEFAULT_EFFECTS).some((f) => f.startsWith('lutyuv'))).toBe(false);
  });

  test('channel matrix joins audio chain', () => {
    expect(channelMatrixFilter(DEFAULT_AUDIO_EFFECTS.channelMatrix)).toBe(
      'pan=stereo|c0=1*c0|c1=1*c1',
    );
    const mono = [0.5, 0.5, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 0, 0, 0];
    expect(channelMatrixFilter(mono)).toContain('0.5*c0+0.5*c1');
    const state = normalizeAudioEffects({ channelMatrixEnabled: true, channelMatrix: mono });
    expect(state.order).toContain('matrix');
    expect(audioFilterChain(state, { channels: 2, replayGainDb: null })).toContain('pan=stereo');
    expect(normalizeAudioEffects({ channelMatrix: [99] }).channelMatrix[0]).toBe(2);
    expect(normalizeAudioEffects({}).channelMatrix).toEqual(DEFAULT_AUDIO_EFFECTS.channelMatrix);
  });
});
