import { describe, expect, test } from 'bun:test';
import { cropScale } from '../../../packages/client/src/lib/crop-scale';
import { cycleAspect } from '../../../packages/client/src/lib/cycle-aspect';
import { cycleCrop } from '../../../packages/client/src/lib/cycle-crop';
import { deinterlaceFilter } from '../../../packages/client/src/lib/deinterlace-filter';
import { displayGraphStages } from '../../../packages/client/src/lib/display-graph-stages';
import { displayStyle } from '../../../packages/client/src/lib/display-style';
import { doubleTapSeekSeconds } from '../../../packages/client/src/lib/double-tap-seek-seconds';
import { effectFilters } from '../../../packages/client/src/lib/effect-filters';
import { geometryFilters } from '../../../packages/client/src/lib/geometry-filters';
import { isDefaultEffects } from '../../../packages/client/src/lib/is-default-effects';
import { normalizeDisplay } from '../../../packages/client/src/lib/normalize-display';
import { normalizeEffects } from '../../../packages/client/src/lib/normalize-effects';
import { parseAspectRatio } from '../../../packages/client/src/lib/parse-aspect-ratio';
import { parseDisplayPrefs } from '../../../packages/client/src/lib/parse-display-prefs';
import { resolveDisplayPrefs } from '../../../packages/client/src/lib/resolve-display-prefs';
import { stepZoom } from '../../../packages/client/src/lib/step-zoom';
import { storeDisplayPrefs } from '../../../packages/client/src/lib/store-display-prefs';
import { swipeAction } from '../../../packages/client/src/lib/swipe-action';
import { DEFAULT_DISPLAY, DEFAULT_EFFECTS } from '../../../packages/client/src/lib/video-display';

describe('video display geometry', () => {
  test('aspect parsing and cycling', () => {
    expect(parseAspectRatio('2.39:1')).toBeCloseTo(2.39);
    expect(parseAspectRatio('16/9')).toBeCloseTo(16 / 9);
    expect(parseAspectRatio('junk')).toBeNull();
    expect(cycleAspect(DEFAULT_DISPLAY).aspect).toBe('16:9');
    expect(cycleCrop(DEFAULT_DISPLAY).crop).toBe('16:9');
  });

  test('normalize clamps junk', () => {
    const state = normalizeDisplay({
      aspect: 'bogus' as never,
      zoom: 99,
      panX: -5,
      rotation: 45 as never,
      cropRect: { x: 0.9, y: 0, width: 0.5, height: 1 },
    });
    expect(state.aspect).toBe('default');
    expect(state.zoom).toBe(8);
    expect(state.panX).toBe(-1);
    expect(state.rotation).toBe(0);
    expect(state.cropRect?.x).toBe(0.5);
    expect(normalizeDisplay({ cropRect: { x: 0, y: 0, width: 1, height: 1 } }).cropRect).toBeNull();
  });

  test('crop scale and zoom steps', () => {
    expect(cropScale(4 / 3, 16 / 9)).toBeCloseTo(4 / 3);
    expect(cropScale(16 / 9, 16 / 9)).toBe(1);
    expect(stepZoom(DEFAULT_DISPLAY, 1).zoom).toBe(1.5);
    expect(stepZoom({ ...DEFAULT_DISPLAY, zoom: 2 }, -1).zoom).toBe(1.5);
    expect(stepZoom({ ...DEFAULT_DISPLAY, zoom: 8 }, 1).zoom).toBe(8);
  });

  test('display style fit, aspect squeeze, rotate, flip', () => {
    expect(displayStyle(DEFAULT_DISPLAY, 16 / 9).objectFit).toBe('contain');
    expect(displayStyle({ ...DEFAULT_DISPLAY, fit: 'fill' }, null).objectFit).toBe('cover');
    expect(displayStyle({ ...DEFAULT_DISPLAY, fit: 'stretch' }, null).objectFit).toBe('fill');
    expect(displayStyle({ ...DEFAULT_DISPLAY, fit: 'original' }, null).objectFit).toBe('none');
    const squeezed = displayStyle({ ...DEFAULT_DISPLAY, aspect: '4:3' }, 16 / 9);
    expect(squeezed.transform).toContain('scale(0.8660, 1.1547)');
    const rotated = displayStyle(
      { ...DEFAULT_DISPLAY, rotation: 90, flipHorizontal: true },
      16 / 9,
    );
    expect(rotated.transform).toContain('rotate(90deg)');
    expect(rotated.transform).toContain('scale(-1.0000, 1.0000)');
    const cropped = displayStyle({ ...DEFAULT_DISPLAY, crop: '4:3' }, 16 / 9);
    expect(cropped.transform).toContain('scale(1.3333, 1.3333)');
  });

  test('geometry filters for snapshot', () => {
    expect(geometryFilters(DEFAULT_DISPLAY)).toEqual([]);
    const filters = geometryFilters({
      ...DEFAULT_DISPLAY,
      crop: '16:9',
      rotation: 90,
      flipVertical: true,
      aspect: '16:9',
    });
    expect(filters[0]).toContain('crop=');
    expect(filters).toContain('transpose=1');
    expect(filters).toContain('vflip');
    expect(filters.at(-1)).toBe('setdar=1.7778');
  });
});

describe('video effects', () => {
  test('deinterlace modes map to filters', () => {
    expect(deinterlaceFilter('off')).toBeNull();
    expect(deinterlaceFilter('bob')).toContain('send_field');
    expect(deinterlaceFilter('discard')).toBe('field=top');
    expect(deinterlaceFilter('phosphor')).toContain('lagfun');
    expect(deinterlaceFilter('blend')).toContain('tmix');
  });

  test('effect filters cover named VLC set', () => {
    const filters = effectFilters(
      normalizeEffects({
        sharpen: 1,
        blur: 2,
        grain: 10,
        sepia: 1,
        invert: true,
        posterize: 8,
        chromaKeyEnabled: true,
        motionBlur: 5,
        edgeDetect: true,
        emboss: true,
        water: true,
        psychedelic: true,
        detelecine: true,
        frameRate: 24,
        toneMap: 'hable',
        colourSpace: 'smpte170m',
        overlay: { ...DEFAULT_EFFECTS.overlay, marqueeText: 'hi: there', timecode: true },
      }),
    ).join(',');
    for (const needle of [
      'unsharp',
      'gblur',
      'noise=alls=10',
      'colorchannelmixer',
      'negate',
      'elbg=l=8',
      'chromakey=color=0x00ff00',
      'tmix=frames=5',
      'edgedetect',
      'convolution',
      'geq=',
      'hue=',
      'detelecine',
      'fps=24',
      'tonemap=tonemap=hable',
      'colorspace=all=smpte170m',
      'drawtext',
      'pts',
    ]) {
      expect(filters).toContain(needle);
    }
    expect(isDefaultEffects(DEFAULT_EFFECTS)).toBe(true);
    expect(effectFilters(DEFAULT_EFFECTS)).toEqual([]);
  });

  test('graph stages for mirror/kaleidoscope/puzzle/gradient/scope/logo', () => {
    const stages = displayGraphStages(
      normalizeEffects({
        mirror: true,
        kaleidoscope: true,
        puzzle: true,
        gradient: true,
        overlay: { ...DEFAULT_EFFECTS.overlay, scope: 'waveform' },
      }),
      '/tmp/logo.png',
    );
    expect(stages).toHaveLength(6);
    expect(stages[0]?.graph).toContain('hstack');
    expect(stages[2]?.graph).toContain('vstack=inputs=3');
    expect(stages[3]?.graph).toContain('gradients=');
    expect(stages[4]?.graph).toContain('waveform=');
    expect(stages[5]?.graph).toContain("movie='/tmp/logo.png'");
    for (const stage of stages) {
      expect(stage.graph).toContain('[out]');
    }
  });

  test('normalize effects clamps and validates colour', () => {
    const fx = normalizeEffects({ posterize: 1, chromaKeyColour: 'red', grain: 500 });
    expect(fx.posterize).toBe(0);
    expect(fx.chromaKeyColour).toBe('#00ff00');
    expect(fx.grain).toBe(100);
  });
});

describe('display persistence and touch', () => {
  test('per-file vs global prefs', () => {
    const value = {
      display: { ...DEFAULT_DISPLAY, aspect: '4:3' as const },
      effects: DEFAULT_EFFECTS,
      adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
      deinterlace: 'off' as const,
    };
    let prefs = parseDisplayPrefs(null);
    prefs = { ...prefs, scope: 'per-file' };
    prefs = storeDisplayPrefs(prefs, 'a.mkv', value);
    expect(resolveDisplayPrefs(prefs, 'a.mkv').display.aspect).toBe('4:3');
    expect(resolveDisplayPrefs(prefs, 'b.mkv').display.aspect).toBe('default');
    const roundTrip = parseDisplayPrefs(JSON.stringify(prefs));
    expect(resolveDisplayPrefs(roundTrip, 'a.mkv').display.aspect).toBe('4:3');
    expect(parseDisplayPrefs('junk').scope).toBe('global');
  });

  test('touch zones and swipes', () => {
    expect(doubleTapSeekSeconds(0.1)).toBe(-10);
    expect(doubleTapSeekSeconds(0.5)).toBe(0);
    expect(doubleTapSeekSeconds(0.9)).toBe(10);
    expect(swipeAction(0, -100, 0.8).kind).toBe('volume');
    expect(swipeAction(0, -100, 0.2).kind).toBe('brightness');
    expect(swipeAction(100, 0, 0.5).kind).toBe('scrub');
    expect(swipeAction(5, 5, 0.5).kind).toBe('none');
  });
});
