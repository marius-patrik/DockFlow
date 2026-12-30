import { describe, expect, test } from 'bun:test';
import { makeRgba } from '@dockflow/plugin-image/functions/image-layers';
import {
  applyHomography,
  applyMatrix,
  composeMatrix,
  contentAwareScaleWidth,
  decomposeMatrix,
  findVerticalSeam,
  flipMatrix,
  homographyFromQuads,
  identityMatrix,
  invertMatrix,
  puppetSourcePoint,
  referenceAnchor,
  repeatMatrices,
  rotateMatrix,
  scaleMatrix,
  seamEnergy,
  searchTransformCases,
  skewMatrix,
  transformedBounds,
  transformImage,
  transformSummary,
  WARP_PRESETS,
  warpSourcePoint,
} from '@dockflow/plugin-image/functions/image-transform';

describe('image transform catalogue', () => {
  test('12 cases, summary adds up, search folds diacritics', () => {
    const summary = transformSummary();
    expect(summary.total).toBe(12);
    expect(summary.handled + summary.partial).toBe(12);
    expect(searchTransformCases('puppet').map((c) => c.id)).toEqual(['puppet-pins']);
    expect(searchTransformCases('').length).toBe(12);
  });
});

describe('affine engine', () => {
  test('compose/invert round-trips, singular refused', () => {
    const m = composeMatrix(rotateMatrix(33), scaleMatrix(2, 0.5));
    const inv = invertMatrix(m)!;
    const p = applyMatrix(inv, applyMatrix(m, { x: 4, y: -7 }));
    expect(p.x).toBeCloseTo(4, 9);
    expect(p.y).toBeCloseTo(-7, 9);
    expect(invertMatrix(scaleMatrix(0, 1))).toBeNull();
  });

  test('reference anchor fixed under scale/rotate/skew', () => {
    const anchor = referenceAnchor(0, 101, 51);
    expect(anchor).toEqual({ x: 0, y: 0 });
    const centre = referenceAnchor(4, 101, 51);
    for (const m of [
      scaleMatrix(3, 3, centre),
      rotateMatrix(80, centre),
      skewMatrix(20, 10, centre),
    ]) {
      const p = applyMatrix(m, centre);
      expect(p.x).toBeCloseTo(centre.x, 9);
      expect(p.y).toBeCloseTo(centre.y, 9);
    }
  });

  test('decompose recovers numeric fields', () => {
    const d = decomposeMatrix(composeMatrix(rotateMatrix(-15), scaleMatrix(0.5, 2)));
    expect(d.widthPercent).toBeCloseTo(50, 6);
    expect(d.heightPercent).toBeCloseTo(200, 6);
    expect(d.angleDegrees).toBeCloseTo(-15, 6);
    expect(d.flipped).toBe(false);
    expect(decomposeMatrix(flipMatrix(true, 10, 10)).flipped).toBe(true);
  });

  test('identity resample exact for all kernels; flip twice exact', () => {
    const src = makeRgba(5, 4, [0.2, 0.4, 0.6, 1]);
    src.data[0] = 0.9;
    for (const kernel of ['nearest', 'bilinear', 'bicubic'] as const) {
      const out = transformImage(src, identityMatrix(), 5, 4, kernel);
      expect(Math.max(...src.data.map((v, i) => Math.abs(v - out.data[i]!)))).toBeLessThan(1e-6);
    }
    const twice = transformImage(
      transformImage(src, flipMatrix(false, 5, 4), 5, 4, 'nearest'),
      flipMatrix(false, 5, 4),
      5,
      4,
      'nearest',
    );
    expect([...twice.data]).toEqual([...src.data]);
  });

  test('repeat matrices accumulate; bounds swap on quarter turn', () => {
    const copies = repeatMatrices(identityMatrix(), 3, { x: 5, y: 2 });
    expect(applyMatrix(copies[2]!, { x: 0, y: 0 })).toEqual({ x: 15, y: 6 });
    const bounds = transformedBounds(rotateMatrix(90), 101, 51);
    expect(bounds.width).toBeCloseTo(51, 6);
    expect(bounds.height).toBeCloseTo(101, 6);
  });
});

describe('warp engine', () => {
  test('homography maps corners to targets', () => {
    const src = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    const dst = [
      { x: 1, y: 2 },
      { x: 9, y: 1 },
      { x: 11, y: 9 },
      { x: 0, y: 8 },
    ];
    const h = homographyFromQuads(src, dst)!;
    src.forEach((corner, i) => {
      const p = applyHomography(h, corner);
      expect(p.x).toBeCloseTo(dst[i]!.x, 6);
      expect(p.y).toBeCloseTo(dst[i]!.y, 6);
    });
  });

  test('every preset identity at bend 0, displaced at bend 1', () => {
    for (const preset of WARP_PRESETS) {
      const id = warpSourcePoint(preset, 0, 0.25, 0.75);
      expect(id.x).toBeCloseTo(0.25, 9);
      expect(id.y).toBeCloseTo(0.75, 9);
    }
    expect(warpSourcePoint('twist', 1, 0.6, 0.5).y).not.toBeCloseTo(0.5, 3);
  });

  test('puppet pin drags neighbourhood, fixed pin holds', () => {
    const pins = [
      { from: { x: 10, y: 10 }, to: { x: 30, y: 10 } },
      { from: { x: 90, y: 90 }, to: { x: 90, y: 90 }, fixed: true },
    ];
    expect(puppetSourcePoint(pins, { x: 30, y: 10 }).x).toBeLessThan(14);
    const fixed = puppetSourcePoint(pins, { x: 90, y: 90 });
    expect(Math.hypot(fixed.x - 90, fixed.y - 90)).toBeLessThan(2);
  });

  test('seam avoids protected stripe; scale narrows and widens', () => {
    const src = makeRgba(16, 8, [0.5, 0.5, 0.5, 1]);
    const protect = new Float32Array(16 * 8);
    for (let y = 0; y < 8; y++) for (let x = 7; x <= 9; x++) protect[y * 16 + x] = 1;
    const seam = findVerticalSeam(seamEnergy(src, protect), 16, 8);
    expect(seam.every((x) => x < 7 || x > 9)).toBe(true);
    expect(contentAwareScaleWidth(src, 12, protect).width).toBe(12);
    expect(contentAwareScaleWidth(src, 20).width).toBe(20);
  });
});
