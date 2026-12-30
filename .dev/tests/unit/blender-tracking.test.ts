import { describe, expect, test } from 'bun:test';
import { distortPoint } from '../../../packages/client/src/lib/blender/distort-point';
import { exportTracking } from '../../../packages/client/src/lib/blender/export-tracking';
import { fitMotion } from '../../../packages/client/src/lib/blender/fit-motion';
import { importTracking } from '../../../packages/client/src/lib/blender/import-tracking';
import { maskCoverage } from '../../../packages/client/src/lib/blender/mask-coverage';
import { maskValueAt } from '../../../packages/client/src/lib/blender/mask-value-at';
import { normalizeTracking } from '../../../packages/client/src/lib/blender/normalize-tracking';
import { patchNcc } from '../../../packages/client/src/lib/blender/patch-ncc';
import { patchSad } from '../../../packages/client/src/lib/blender/patch-sad';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';
import { searchPattern } from '../../../packages/client/src/lib/blender/search-pattern';
import { solveReadout } from '../../../packages/client/src/lib/blender/solve-readout';
import { stabilizationAt } from '../../../packages/client/src/lib/blender/stabilization-at';
import { TRACKING_CATALOGUE } from '../../../packages/client/src/lib/blender/tracking';
import { applyTrackingOperator } from '../../../packages/client/src/lib/blender/tracking-operators';
import { undistortPoint } from '../../../packages/client/src/lib/blender/undistort-point';

describe('blender motion tracking', () => {
  test('normalize repairs junk and defaults', () => {
    const document = defaultSceneDocument();
    document.tracking = {
      clip: { frameStart: 10, frameEnd: 2, proxySizePercent: 999 },
      tracks: [{ id: 'a', motionModel: 'bogus', markers: [{ frame: 5, x: 9, y: -9 }] }],
      solve: { focalLength: 0, distortion: { k1: 99 } },
    } as never;
    const tracking = normalizeTracking(document);
    expect(tracking.clip.frameEnd).toBe(10);
    expect(tracking.clip.proxySizePercent).toBe(100);
    expect(tracking.tracks[0]?.motionModel).toBe('translation');
    expect(tracking.tracks[0]?.markers[0]?.x).toBe(2);
    expect(tracking.solve.focalLength).toBe(1);
    expect(tracking.solve.distortion.k1).toBe(2);
    expect(TRACKING_CATALOGUE.operators.length).toBe(15);
  });

  test('pattern matching SAD/NCC and search finds offset', () => {
    expect(patchSad([0, 10], [0, 10])).toBe(0);
    expect(patchNcc([0, 10, 20], [0, 10, 20])).toBeCloseTo(1);
    const image = new Array(100).fill(0);
    // 3x3 bright pattern centred at (7, 6) in a 10x10 image
    for (let y = 5; y <= 7; y++) for (let x = 6; x <= 8; x++) image[y * 10 + x] = 100;
    const pattern = new Array(9).fill(100);
    const found = searchPattern(image, 10, 10, pattern, 3, 3, 5, 5, 4, 'sad');
    expect(found.x).toBe(7);
    expect(found.y).toBe(6);
    expect(found.score).toBe(0);
  });

  test('motion fits: translation, similarity, affine, perspective', () => {
    const src = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ];
    const moved = src.map((p) => ({ x: p.x + 0.1, y: p.y - 0.2 }));
    expect(fitMotion('translation', src, moved).meanError).toBeCloseTo(0);
    const scaled = src.map((p) => ({ x: p.x * 2 + 0.1, y: p.y * 2 }));
    expect(fitMotion('translationScale', src, scaled).meanError).toBeCloseTo(0);
    const sheared = src.map((p) => ({ x: p.x + 0.5 * p.y, y: p.y }));
    expect(fitMotion('affine', src, sheared).meanError).toBeCloseTo(0);
    const warped = src.map((p) => {
      const w = 1 + 0.2 * p.x;
      return { x: p.x / w, y: p.y / w };
    });
    expect(fitMotion('perspective', src, warped).meanError).toBeLessThan(1e-9);
  });

  test('Brown distortion round-trips through undistort', () => {
    const d = { k1: -0.2, k2: 0.05, k3: 0, p1: 0.001, p2: -0.002 };
    const p = { x: 0.8, y: 0.3 };
    const distorted = distortPoint(p, d);
    expect(Math.abs(distorted.x - p.x)).toBeGreaterThan(0.001);
    const back = undistortPoint(distorted, d);
    expect(back.x).toBeCloseTo(p.x, 6);
    expect(back.y).toBeCloseTo(p.y, 6);
  });

  test('operators, solve readout, stabilization, mask, export/import', () => {
    const document = defaultSceneDocument();
    applyTrackingOperator(document, { operator: 'addTrack', frame: 1, x: 0.4, y: 0.5 });
    applyTrackingOperator(document, { operator: 'addMarker', frame: 50, x: 0.6, y: 0.5 });
    applyTrackingOperator(document, { operator: 'addTrack', frame: 1, x: 0.6, y: 0.5, name: 'B' });
    applyTrackingOperator(document, { operator: 'addMarker', frame: 50, x: 0.8, y: 0.5 });
    const tracking = normalizeTracking(document);
    tracking.stabilization.translationTrackId = tracking.tracks[0]?.id ?? '';
    tracking.stabilization.anchorFrame = 1;
    const stab = stabilizationAt(tracking, 50);
    expect(stab.dx).toBeCloseTo(-0.2);
    const readout = solveReadout(tracking);
    expect(readout.trackCount).toBe(2);
    expect(readout.markerCount).toBe(4);
    expect(readout.warnings.length).toBeGreaterThan(0);

    applyTrackingOperator(document, { operator: 'addMask', name: 'Hero' });
    applyTrackingOperator(document, { operator: 'addMaskLayer' });
    for (const [x, y] of [
      [0.25, 0.25],
      [0.75, 0.25],
      [0.75, 0.75],
      [0.25, 0.75],
    ] as const)
      applyTrackingOperator(document, { operator: 'addMaskPoint', x, y });
    const withMask = normalizeTracking(document);
    const maskId = withMask.masks[0]?.id ?? '';
    expect(maskValueAt(withMask, maskId, 1, { x: 0.5, y: 0.5 })).toBe(1);
    expect(maskValueAt(withMask, maskId, 1, { x: 0.05, y: 0.05 })).toBe(0);
    expect(maskCoverage(withMask, maskId, 1)).toBeCloseTo(0.25, 1);

    const exported = exportTracking(withMask);
    expect(exported.usd).toContain('def Camera');
    const fresh = defaultSceneDocument();
    expect(importTracking(fresh, exported.json)).toBe(2);
  });
});
