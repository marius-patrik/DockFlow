import { describe, expect, test } from 'bun:test';
import { validateSettings } from '@dockflow/plugin-preferences/functions/settings-validation';
import { isCssColor } from '@/lib/color/is-css-color';
import { NAMED_CSS_COLORS } from '@/lib/color/named-css-colors';
import { parseCssColor } from '@/lib/color/parse-css-color';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { validateSettings } from '@/lib/validate-settings';

describe('colour format freedom (§A)', () => {
  test('hsl in every syntax and hue unit', () => {
    expect(parseCssColor('hsl(120 100% 50%)')).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    expect(parseCssColor('hsl(0.5turn, 100%, 50%)')).toEqual({ r: 0, g: 255, b: 255, a: 1 });
    expect(parseCssColor('hsla(240, 100%, 50%, 0.25)')?.a).toBe(0.25);
    expect(parseCssColor('hsl(-120 100% 50%)')).toEqual({ r: 0, g: 0, b: 255, a: 1 });
    expect(parseCssColor(`hsl(${Math.PI}rad 100% 50%)`)).toEqual({ r: 0, g: 255, b: 255, a: 1 });
    expect(parseCssColor('hsl(200grad 100% 50%)')).toEqual({ r: 0, g: 255, b: 255, a: 1 });
  });

  test('named colours, percentage and none channels', () => {
    expect(Object.keys(NAMED_CSS_COLORS)).toHaveLength(148);
    expect(parseCssColor('rebeccapurple')).toEqual({ r: 102, g: 51, b: 153, a: 1 });
    expect(parseCssColor('rgb(100% 0% 0% / 50%)')).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
    expect(parseCssColor('rgb(none 255 none)')).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    expect(parseCssColor('oklch(60% 0.15 0.5turn)')?.g).toBeGreaterThan(100);
  });

  test('color-mix in srgb, oklch and hsl, nested, with alpha scaling', () => {
    expect(parseCssColor('color-mix(in srgb, red, blue)')).toEqual({ r: 128, g: 0, b: 128, a: 1 });
    const oklchMix = parseCssColor('color-mix(in oklch, red 25%, blue)');
    expect(oklchMix?.b).toBeGreaterThan(200);
    expect(oklchMix?.r).toBeLessThan(160);
    // Percentages under 100 normalise the weights and scale alpha.
    expect(parseCssColor('color-mix(in srgb, red 30%, blue 30%)')).toEqual({
      r: 128,
      g: 0,
      b: 128,
      a: 0.6,
    });
    // Longer hue arc from red to blue passes through green.
    expect(parseCssColor('color-mix(in hsl longer hue, red, blue)')).toEqual({
      r: 0,
      g: 255,
      b: 0,
      a: 1,
    });
    expect(parseCssColor('color-mix(in srgb, color-mix(in srgb, red, white), black)')).toEqual({
      r: 128,
      g: 64,
      b: 64,
      a: 1,
    });
    expect(parseCssColor('color-mix(in srgb, transparent, blue)')?.a).toBe(0.5);
  });

  test('alpha always comes from the value itself', () => {
    expect(parseCssColor('#ff000080')?.a).toBeCloseTo(0.5, 2);
    expect(parseCssColor('#f008')?.a).toBeCloseTo(0.53, 2);
    expect(parseCssColor('oklch(0.6 0.15 20 / 40%)')?.a).toBe(0.4);
    expect(parseCssColor('lab(53% 80 67 / 0.3)')?.a).toBe(0.3);
  });

  test('validator accepts browser-resolved forms, rejects junk', () => {
    for (const ok of [
      'lab(60% 20 -30)',
      'hsl(200 50% 50%)',
      'rebeccapurple',
      'color-mix(in oklch, red, blue)',
      'var(--accent)',
      'color-mix(in oklch, var(--accent) 40%, transparent)',
      'oklch(from red l c h)',
      'CanvasText',
      'currentcolor',
    ]) {
      expect(isCssColor(ok)).toBe(true);
    }
    for (const bad of ['', 'notacolour', 'rgb(1,2)', '#12345', 'url(x)', '12px']) {
      expect(isCssColor(bad)).toBe(false);
    }
  });

  test('settings colour fields accept every CSS format', () => {
    const values = { ...SETTING_DEFAULTS };
    const colourKey = Object.keys(values).find(
      (key) => typeof values[key] === 'string' && String(values[key]).startsWith('#'),
    ) as string;
    expect(colourKey).toBeTruthy();
    for (const ok of ['lab(60% 20 -30)', 'color-mix(in srgb, red, blue)', 'rebeccapurple']) {
      const errors = validateSettings({ ...values, [colourKey]: ok });
      expect(errors[colourKey]).toBeUndefined();
    }
    const errors = validateSettings({ ...values, [colourKey]: 'notacolour' });
    expect(errors[colourKey]).toContain('CSS colour');
  });
});
