import { describe, expect, test } from 'bun:test';
import { hairlineWidth } from '../../../packages/client/src/lib/pixel-snap/hairline-width';
import { pixelSnapVars } from '../../../packages/client/src/lib/pixel-snap/pixel-snap-vars';
import { snapToDevicePixel } from '../../../packages/client/src/lib/pixel-snap/snap-to-device-pixel';

describe('pixel snapping at fractional ratios (UX §6, row 41)', () => {
  test('a hairline is exactly one device pixel at every scaling', () => {
    for (const ratio of [1, 1.25, 1.5, 2, 2.75]) {
      expect(hairlineWidth(ratio) * ratio).toBeCloseTo(1, 10);
    }
    expect(hairlineWidth(1)).toBe(1);
    expect(hairlineWidth(1.25)).toBeCloseTo(0.8, 10);
    expect(hairlineWidth(2)).toBe(0.5);
  });

  test('lengths snap onto the physical pixel grid', () => {
    // 1 CSS px at 125% is 1.25 device px; snapped it covers exactly 1.
    expect(snapToDevicePixel(1, 1.25)).toBeCloseTo(0.8, 10);
    expect(snapToDevicePixel(1, 1.5)).toBeCloseTo(4 / 3, 10);
    expect(snapToDevicePixel(10.3, 1.5)).toBeCloseTo(10, 10);
    expect(snapToDevicePixel(10.3, 1)).toBe(10);
    for (const ratio of [1.25, 1.5, 2.75]) {
      const snapped = snapToDevicePixel(37.42, ratio);
      expect(Number.isInteger(Math.round(snapped * ratio))).toBe(true);
      expect(snapped * ratio).toBeCloseTo(Math.round(snapped * ratio), 10);
    }
  });

  test('an unusable ratio falls back to the unscaled grid', () => {
    expect(hairlineWidth(0)).toBe(1);
    expect(hairlineWidth(Number.NaN)).toBe(1);
    expect(snapToDevicePixel(10.6, -2)).toBe(11);
  });

  test('published vars carry the hairline and its ratio', () => {
    expect(pixelSnapVars(1.25)).toEqual({
      '--df-hairline': '0.8px',
      '--df-device-pixel-ratio': '1.25',
    });
    expect(pixelSnapVars(1)).toEqual({
      '--df-hairline': '1px',
      '--df-device-pixel-ratio': '1',
    });
  });
});
