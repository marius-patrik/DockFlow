import { describe, expect, test } from 'bun:test';
import {
  hdrToning,
  luminance,
  shadowsHighlights,
} from '@dockflow/plugin-image/functions/image-adjustments';
import {
  adjustmentSpatialRadius,
  applyAdjustmentPixel,
  blurredLuminance,
} from '../../../packages/server/src/image-core';

describe('HDR toning + shadows/highlights radius tranche (PLAN 27)', () => {
  test('blurred luminance spreads a bright centre by radius, identity at 0', () => {
    const plane = new Float32Array(9 * 9);
    plane[4 * 9 + 4] = 255;
    const blurred = blurredLuminance(plane, 9, 9, 2);
    expect(blurred[4 * 9 + 4]!).toBeGreaterThan(0);
    expect(blurred[4 * 9 + 4]!).toBeLessThan(255);
    expect(blurred[4 * 9 + 5]!).toBeGreaterThan(0);
    expect(blurred[0]!).toBeLessThan(blurred[4 * 9 + 4]!);
    expect([...blurredLuminance(plane, 9, 9, 0)]).toEqual([...plane]);
    const flat = blurredLuminance(new Float32Array(16).fill(80), 4, 4, 3);
    expect(flat[5]!).toBeCloseTo(80, 5);
  });

  test('spatial radius only for shadows/highlights and local adaptation', () => {
    expect(adjustmentSpatialRadius('shadows-highlights', {})).toBe(30);
    expect(
      adjustmentSpatialRadius('shadows-highlights', { shadowRadius: 5, highlightRadius: 9 }),
    ).toBe(9);
    expect(adjustmentSpatialRadius('hdr-toning', {})).toBe(30);
    expect(adjustmentSpatialRadius('hdr-toning', { hdrMethod: 'curve' })).toBe(0);
    expect(adjustmentSpatialRadius('levels', {})).toBe(0);
  });

  test('radius mask: dark pixel in bright region lifts less than in dark region', () => {
    const params = { shadowAmount: 1, highlightAmount: 0, shadowTone: 50 };
    const inDark = applyAdjustmentPixel('shadows-highlights', params, 30, 30, 30, false, 30);
    const inBright = applyAdjustmentPixel('shadows-highlights', params, 30, 30, 30, false, 240);
    expect(inDark[0]).toBeGreaterThan(60);
    expect(inBright[0]).toBe(30);
    const clientDark = shadowsHighlights(
      { r: 30, g: 30, b: 30 },
      { shadowsAmount: 100, shadowsTone: 50, localLuminance: 30 },
    );
    const clientBright = shadowsHighlights(
      { r: 30, g: 30, b: 30 },
      { shadowsAmount: 100, shadowsTone: 50, localLuminance: 240 },
    );
    expect(luminance(clientDark)).toBeGreaterThan(luminance(clientBright) + 20);
  });

  test('tone width, colour correction, midtone contrast and clips act', () => {
    const narrow = applyAdjustmentPixel(
      'shadows-highlights',
      { shadowAmount: 1, highlightAmount: 0, shadowTone: 10 },
      100,
      100,
      100,
    );
    const wide = applyAdjustmentPixel(
      'shadows-highlights',
      { shadowAmount: 1, highlightAmount: 0, shadowTone: 90 },
      100,
      100,
      100,
    );
    expect(wide[0]).toBeGreaterThan(narrow[0]);
    const corrected = applyAdjustmentPixel(
      'shadows-highlights',
      { shadowAmount: 0.5, highlightAmount: 0, colourCorrection: 100 },
      60,
      30,
      30,
    );
    const plain = applyAdjustmentPixel(
      'shadows-highlights',
      { shadowAmount: 0.5, highlightAmount: 0 },
      60,
      30,
      30,
    );
    expect(corrected[0] - corrected[1]).toBeGreaterThan(plain[0] - plain[1]);
    const contrasted = applyAdjustmentPixel(
      'shadows-highlights',
      { shadowAmount: 0, highlightAmount: 0, midtoneContrast: 100 },
      64,
      64,
      64,
    );
    expect(contrasted[0]).toBeLessThan(64);
    const clipped = applyAdjustmentPixel(
      'shadows-highlights',
      { shadowAmount: 0, highlightAmount: 0, blackClip: 10, whiteClip: 10 },
      128,
      128,
      128,
    );
    expect(clipped[0]).toBeCloseTo(128, 0);
    const clippedDark = applyAdjustmentPixel(
      'shadows-highlights',
      { shadowAmount: 0, highlightAmount: 0, blackClip: 10, whiteClip: 10 },
      26,
      26,
      26,
    );
    expect(clippedDark[0]).toBeLessThan(5);
  });

  test('HDR methods: exposure/gamma, compression, equalize, curve extrapolate', () => {
    const exposed = applyAdjustmentPixel(
      'hdr-toning',
      { hdrMethod: 'exposure-gamma', exposure: 1, gamma: 1 },
      100,
      50,
      25,
      true,
    );
    expect(exposed[0]).toBeCloseTo(200, 5);
    const compressed = applyAdjustmentPixel(
      'hdr-toning',
      { hdrMethod: 'highlight-compression' },
      510,
      255,
      0,
      true,
    );
    expect(compressed[0]).toBeLessThan(510);
    expect(compressed[0] / compressed[1]).toBeCloseTo(2, 5);
    const equalized = applyAdjustmentPixel(
      'hdr-toning',
      { hdrMethod: 'equalize-histogram', equalizeCdf: [0, 0.5, 1] },
      128,
      128,
      128,
    );
    expect(equalized[0]).toBeCloseTo(128, 0);
    const curve = applyAdjustmentPixel(
      'hdr-toning',
      {
        hdrMethod: 'curve',
        curvePoints: [
          { x: 0, y: 0 },
          { x: 128, y: 192 },
          { x: 255, y: 255 },
        ],
      },
      128,
      64,
      32,
      true,
    );
    expect(curve[0]).toBeGreaterThan(128);
    const curveHdr = applyAdjustmentPixel(
      'hdr-toning',
      {
        hdrMethod: 'curve',
        curvePoints: [
          { x: 0, y: 0 },
          { x: 255, y: 255 },
        ],
      },
      510,
      510,
      510,
      true,
    );
    expect(curveHdr[0]).toBeCloseTo(510, 5);
    const clientCurve = hdrToning({ r: 128, g: 128, b: 128 }, 'curve', {
      curvePoints: [
        { x: 0, y: 0 },
        { x: 128, y: 200 },
        { x: 255, y: 255 },
      ],
    });
    expect(clientCurve.r).toBeCloseTo(200, 0);
  });

  test('local adaptation: detail residual and shadow/highlight ends act', () => {
    const base = { hdrMethod: 'local-adaptation' as const, hdrStrength: 80, hdrDetail: 50 };
    const flat = applyAdjustmentPixel('hdr-toning', base, 60, 60, 60, false, 60);
    const detailed = applyAdjustmentPixel(
      'hdr-toning',
      { ...base, hdrDetail: 150 },
      90,
      90,
      90,
      false,
      60,
    );
    const noDetail = applyAdjustmentPixel(
      'hdr-toning',
      { ...base, hdrDetail: 0 },
      90,
      90,
      90,
      false,
      60,
    );
    expect(detailed[0]).toBeGreaterThan(noDetail[0] + 10);
    expect(flat[0]).toBeLessThan(60); // strength steepens the base sigmoid
    const shadowLift = applyAdjustmentPixel(
      'hdr-toning',
      { ...base, hdrShadow: 100 },
      40,
      40,
      40,
      false,
      40,
    );
    const noLift = applyAdjustmentPixel('hdr-toning', base, 40, 40, 40, false, 40);
    expect(shadowLift[0]).toBeGreaterThan(noLift[0]);
    const highlightPull = applyAdjustmentPixel(
      'hdr-toning',
      { ...base, hdrHighlight: 100 },
      220,
      220,
      220,
      false,
      220,
    );
    const noPull = applyAdjustmentPixel('hdr-toning', base, 220, 220, 220, false, 220);
    expect(highlightPull[0]).toBeLessThan(noPull[0]);
    const saturated = applyAdjustmentPixel(
      'hdr-toning',
      { ...base, saturation: 0.5 },
      160,
      80,
      80,
      false,
      106,
    );
    const plain = applyAdjustmentPixel('hdr-toning', base, 160, 80, 80, false, 106);
    expect(saturated[0] - saturated[1]).toBeGreaterThan(plain[0] - plain[1]);
    const clientLocal = hdrToning({ r: 40, g: 40, b: 40 }, 'local-adaptation', {
      strength: 80,
      detail: 50,
      shadow: 100,
      localLuminance: 40,
    });
    expect(clientLocal.r).toBeGreaterThan(40);
  });
});
