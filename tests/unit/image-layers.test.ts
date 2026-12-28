import { describe, expect, test } from 'bun:test';
import {
  applyKnockout,
  blendIfFactor,
  blendRgb,
  compositeRgba,
  evaluateStack,
  flattenStack,
  LAYER_BLEND_MODES,
  layersSummary,
  makeRgba,
  maxChannelDiff,
  rgbaStats,
  type StackLayer,
  searchLayersCases,
} from '../../src/lib/image-layers';

const solid = (w: number, h: number, c: [number, number, number, number]) => makeRgba(w, h, c);

describe('image layers & compositing (§46)', () => {
  test('catalogue search folds diacritics and summary counts', () => {
    expect(layersSummary().total).toBe(12);
    expect(searchLayersCases('knockout').length).toBe(1);
    expect(searchLayersCases('').length).toBe(12);
    expect(LAYER_BLEND_MODES.length).toBe(29);
  });

  test('blend mode spot values exact', () => {
    const dst: [number, number, number] = [0.25, 0.5, 0.75];
    const src: [number, number, number] = [0.8, 0.4, 0.2];
    blendRgb('multiply', dst, src).forEach((v, c) => {
      expect(v).toBeCloseTo([0.2, 0.2, 0.15][c]!);
    });
    expect(blendRgb('screen', dst, src)[0]).toBeCloseTo(0.85);
    blendRgb('difference', dst, src).forEach((v, c) => {
      expect(v).toBeCloseTo([0.55, 0.1, 0.55][c]!);
    });
    blendRgb('overlay', [0.5, 0.5, 0.5], src).forEach((v, c) => {
      expect(v).toBeCloseTo(src[c]!);
    });
    expect(blendRgb('hard-mix', dst, src).every((v) => v === 0 || v === 1)).toBe(true);
    // Component modes: color takes hue/sat of src, lightness of dst.
    const coloured = blendRgb('color', [0.5, 0.5, 0.5], [1, 0, 0]);
    expect(coloured[0]).toBeGreaterThan(coloured[1]);
    expect(blendRgb('darker-color', dst, src)).toEqual(dst);
    expect(blendRgb('lighter-color', dst, src)).toEqual(src);
  });

  test('porter-duff partial alpha and opacity/fill separation', () => {
    const dst = solid(1, 1, [1, 0, 0, 0.5]);
    compositeRgba(dst, solid(1, 1, [0, 0, 1, 0.5]));
    expect(dst.data[3]).toBeCloseTo(0.75);
    expect(dst.data[0]).toBeCloseTo(1 / 3);
    expect(dst.data[2]).toBeCloseTo(2 / 3);
    const white = solid(1, 1, [1, 1, 1, 1]);
    compositeRgba(white, solid(1, 1, [0, 0, 0, 1]), { fillOpacity: 0 });
    expect(white.data[0]).toBe(1);
    compositeRgba(white, solid(1, 1, [0, 0, 0, 1]), { opacity: 0.5 });
    expect(white.data[0]).toBeCloseTo(0.5);
    expect(() => compositeRgba(solid(2, 2, [0, 0, 0, 1]), solid(1, 1, [0, 0, 0, 1]))).toThrow();
  });

  test('dissolve deterministic, behind and clear', () => {
    const a = solid(20, 20, [1, 1, 1, 1]);
    const b = solid(20, 20, [1, 1, 1, 1]);
    compositeRgba(a, solid(20, 20, [0, 0, 0, 1]), { mode: 'dissolve', opacity: 0.5 });
    compositeRgba(b, solid(20, 20, [0, 0, 0, 1]), { mode: 'dissolve', opacity: 0.5 });
    expect(maxChannelDiff(a, b)).toBe(0);
    expect(rgbaStats(a).meanColour[0]).toBeGreaterThan(0.35);
    expect(rgbaStats(a).meanColour[0]).toBeLessThan(0.65);
    const behind = solid(1, 1, [1, 0, 0, 0.5]);
    compositeRgba(behind, solid(1, 1, [0, 0, 1, 1]), { mode: 'behind' });
    expect(behind.data[3]).toBe(1);
    expect(behind.data[0]).toBeCloseTo(0.5);
    const clear = solid(1, 1, [1, 0, 0, 1]);
    compositeRgba(clear, solid(1, 1, [0, 0, 0, 0.5]), { mode: 'clear' });
    expect(clear.data[3]).toBeCloseTo(0.5);
    expect(clear.data[0]).toBe(1);
  });

  test('clipping chain confined to base alpha', () => {
    const base = makeRgba(10, 10);
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 5; x++) base.data.set([1, 0, 0, 1], (y * 10 + x) * 4);
    const layers: StackLayer[] = [
      { id: 'base', image: base },
      { id: 'clip', image: solid(10, 10, [0, 0, 1, 1]), clipped: true },
      { id: 'clip2', image: solid(10, 10, [0, 1, 0, 0.5]), clipped: true },
    ];
    const out = evaluateStack(10, 10, layers);
    expect(out.data[(0 * 10 + 7) * 4 + 3]).toBe(0);
    expect(out.data[(0 * 10 + 2) * 4 + 1]).toBeGreaterThan(0.4);
  });

  test('groups pass-through vs isolated differ; hidden group skipped', () => {
    const layers: StackLayer[] = [
      { id: 'bg', image: solid(4, 4, [0.5, 0.5, 0.5, 1]) },
      { id: 'm', image: solid(4, 4, [0.8, 0.8, 0.8, 0.5]), mode: 'multiply', groupId: 'g' },
    ];
    const passThrough = evaluateStack(4, 4, layers, [{ id: 'g', passThrough: true }]);
    const isolated = evaluateStack(4, 4, layers, [{ id: 'g', passThrough: false }]);
    expect(passThrough.data[0]).toBeLessThan(0.5);
    expect(isolated.data[0]).toBeGreaterThan(0.5);
    const hidden = evaluateStack(4, 4, layers, [{ id: 'g', passThrough: true, visible: false }]);
    expect(hidden.data[0]).toBeCloseTo(0.5);
  });

  test('merge equivalence and flatten opaque', () => {
    const layers: StackLayer[] = [
      { id: 'a', image: solid(6, 6, [0.8, 0.2, 0.2, 0.9]) },
      { id: 'b', image: solid(6, 6, [0.2, 0.2, 0.9, 0.6]), mode: 'screen' },
    ];
    const merged = evaluateStack(6, 6, layers);
    const remerged = evaluateStack(6, 6, [{ id: 'm', image: merged }]);
    expect(maxChannelDiff(merged, remerged)).toBeLessThan(1e-9);
    expect(rgbaStats(flattenStack(6, 6, layers)).opaqueFraction).toBe(1);
  });

  test('blend-if ramps, channel restrictions, knockout', () => {
    const src = makeRgba(4, 1);
    [0, 0.33, 0.66, 1].forEach((v, x) => {
      src.data.set([v, v, v, 1], x * 4);
    });
    const factor = blendIfFactor(
      src,
      solid(4, 1, [0.5, 0.5, 0.5, 1]),
      { low: 0.2, lowFeather: 0.4, highFeather: 0.6, high: 0.8 },
      null,
    );
    expect(factor[0]).toBe(0);
    expect(factor[3]).toBe(0);
    expect(factor[1]).toBeGreaterThan(0);
    expect(factor[1]).toBeLessThan(1);
    const dst = solid(1, 1, [0.2, 0.4, 0.6, 1]);
    compositeRgba(dst, solid(1, 1, [1, 1, 1, 1]), { channels: [true, false, false] });
    expect([dst.data[0], dst.data[1], dst.data[2]]).toEqual([
      1, 0.4000000059604645, 0.6000000238418579,
    ]);
    const backdrop = solid(4, 4, [1, 0, 0, 1]);
    const knockout = makeRgba(4, 4);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 2; x++) knockout.data.set([0, 0, 0, 1], (y * 4 + x) * 4);
    applyKnockout(backdrop, knockout);
    expect(backdrop.data[3]).toBe(0);
    expect(backdrop.data[(0 * 4 + 3) * 4 + 3]).toBe(1);
  });
});
    blendRgb('multiply', dst, src).forEach((v, c) => expect(v).toBeCloseTo([0.2, 0.2, 0.15][c]!));
    blendRgb('difference', dst, src).forEach((v, c) =>
      expect(v).toBeCloseTo([0.55, 0.1, 0.55][c]!),
    blendRgb('overlay', [0.5, 0.5, 0.5], src).forEach((v, c) => expect(v).toBeCloseTo(src[c]!));
    [0, 0.33, 0.66, 1].forEach((v, x) => src.data.set([v, v, v, 1], x * 4));
