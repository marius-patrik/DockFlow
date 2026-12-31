import { describe, expect, test } from 'bun:test';
import { clampToByte } from '../../../packages/client/src/lib/color/clamp-to-byte';
import { cssColorToHex } from '../../../packages/client/src/lib/color/css-color-to-hex';
import { normalizeCssColor } from '../../../packages/client/src/lib/color/normalize-css-color';
import { parseCssColor } from '../../../packages/client/src/lib/color/parse-css-color';
import { rgbaToHex } from '../../../packages/client/src/lib/color/rgba-to-hex';
import { withAlpha } from '../../../packages/client/src/lib/color/with-alpha';

describe('clampToByte', () => {
  test('clamps and rounds into 0-255', () => {
    expect(clampToByte(-5)).toBe(0);
    expect(clampToByte(300)).toBe(255);
    expect(clampToByte(12.6)).toBe(13);
    expect(clampToByte(128)).toBe(128);
  });
});

describe('parseCssColor', () => {
  test('short hex expands digits (Monaco crash class)', () => {
    expect(parseCssColor('#000')).toEqual({ r: 0, g: 0, b: 0, a: 1 });
    expect(parseCssColor('#f80')).toEqual({ r: 255, g: 136, b: 0, a: 1 });
  });

  test('long hex with and without alpha', () => {
    expect(parseCssColor('#1e1e1e')).toEqual({ r: 30, g: 30, b: 30, a: 1 });
    const withAlpha = parseCssColor('#ffffff0a');
    expect(withAlpha?.r).toBe(255);
    expect(withAlpha?.a).toBeCloseTo(10 / 255);
  });

  test('rgb/rgba comma and space syntax, percent alpha', () => {
    expect(parseCssColor('rgb(10, 20, 30)')).toEqual({ r: 10, g: 20, b: 30, a: 1 });
    expect(parseCssColor('rgb(10 20 30 / 50%)')?.a).toBe(0.5);
    expect(parseCssColor('rgba(999, 0, 0, 0.25)')).toEqual({ r: 255, g: 0, b: 0, a: 0.25 });
  });

  test('oklch converts to sRGB', () => {
    expect(parseCssColor('oklch(1 0 0)')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor('oklch(0 0 0)')).toEqual({ r: 0, g: 0, b: 0, a: 1 });
    expect(parseCssColor('oklch(70% 0.1 200 / 0.5)')?.a).toBe(0.5);
  });

  test('hsl/hsla in comma and space syntax, angle units', () => {
    expect(parseCssColor('hsl(0 100% 50%)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor('hsl(120, 100%, 25%)')).toEqual({ r: 0, g: 128, b: 0, a: 1 });
    expect(parseCssColor('hsla(240 100% 50% / 50%)')).toEqual({ r: 0, g: 0, b: 255, a: 0.5 });
    expect(parseCssColor('hsl(0.5turn 100% 50%)')).toEqual({ r: 0, g: 255, b: 255, a: 1 });
    expect(parseCssColor('hsl(-120 100% 50%)')).toEqual({ r: 0, g: 0, b: 255, a: 1 });
  });

  test('named colours', () => {
    expect(parseCssColor('rebeccapurple')).toEqual({ r: 102, g: 51, b: 153, a: 1 });
    expect(parseCssColor('SteelBlue')).toEqual({ r: 70, g: 130, b: 180, a: 1 });
  });

  test('color-mix in srgb with percentage normalisation', () => {
    expect(parseCssColor('color-mix(in srgb, red, blue)')).toEqual({
      r: 128,
      g: 0,
      b: 128,
      a: 1,
    });
    expect(parseCssColor('color-mix(in srgb, #000 25%, #fff)')).toEqual({
      r: 191,
      g: 191,
      b: 191,
      a: 1,
    });
    const translucent = parseCssColor('color-mix(in srgb, red 30%, blue 30%)');
    expect(translucent?.a).toBeCloseTo(0.6);
    expect(translucent?.r).toBe(128);
  });

  test('color-mix in oklab/oklch and nested colours', () => {
    const grey = parseCssColor('color-mix(in oklab, black, white)');
    expect(grey?.r).toBe(grey?.g);
    expect(grey?.g).toBe(grey?.b);
    expect(grey?.r).toBeGreaterThan(90);
    expect(grey?.r).toBeLessThan(110);
    const nested = parseCssColor('color-mix(in oklch, hsl(0 100% 50%), rgb(0 0 255))');
    expect(nested).not.toBeNull();
    expect(parseCssColor('color-mix(in hsl, red, blue)')).toEqual({ r: 255, g: 0, b: 255, a: 1 });
    expect(parseCssColor('color-mix(in srgb, red)')).toBeNull();
  });

  test('transparent and garbage', () => {
    expect(parseCssColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(parseCssColor('not-a-color')).toBeNull();
    expect(parseCssColor('#12')).toBeNull();
    expect(parseCssColor('')).toBeNull();
  });
});

describe('rgbaToHex / cssColorToHex / normalizeCssColor', () => {
  test('hex output pads and appends alpha only when translucent', () => {
    expect(rgbaToHex({ r: 0, g: 5, b: 255, a: 1 })).toBe('#0005ff');
    expect(rgbaToHex({ r: 255, g: 255, b: 255, a: 0 })).toBe('#ffffff00');
  });

  test('round-trip through hex', () => {
    expect(cssColorToHex('#abc')).toBe('#aabbcc');
    expect(cssColorToHex('rgb(30, 30, 30)')).toBe('#1e1e1e');
    expect(cssColorToHex('garbage')).toBeNull();
  });

  test('normalize falls back safely', () => {
    expect(normalizeCssColor('#fff', '#000')).toBe('#ffffff');
    expect(normalizeCssColor('garbage', '#123456')).toBe('#123456');
    expect(normalizeCssColor('garbage', 'also-garbage')).toBe('#000000');
  });
});
// hsl is a supported polar interpolation space: red/blue meet at magenta.
expect(parseCssColor('color-mix(in xyz, red, blue)')).toBeNull();

describe('withAlpha', () => {
  test('opaque source fades to the given fraction', () => {
    expect(withAlpha('#ffffff', 0.8)).toBe('#ffffffcc');
    expect(withAlpha('#000000', 0.45)).toBe('#00000073');
  });

  // #1834: dark --border is white at 10%; the column ruler derives
  // withAlpha(border, 0.8) and must stay a faint hairline, never the
  // near-opaque white line alpha replacement produced (#ffffffcc).
  test('translucent source scales its own alpha, never brightens', () => {
    const border = cssColorToHex('oklch(1 0 0 / 10%)');
    expect(border).toBe('#ffffff1a');
    expect(withAlpha(border ?? '', 0.8)).toBe('#ffffff15');
    expect(withAlpha(border ?? '', 0.7)).toBe('#ffffff12');
    expect(withAlpha('#ffffff2e', 0.45)).toBe('#ffffff15');
  });

  test('transparent stays transparent; unparseable passes through', () => {
    expect(withAlpha('#12345600', 0.65)).toBe('#12345600');
    expect(withAlpha('garbage', 0.5)).toBe('garbage');
  });
});
