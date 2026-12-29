import { describe, expect, test } from 'bun:test';
import { ACCENT_PRESETS } from '../../../packages/client/src/lib/accessibility/accent-presets';
import { resolveAccentPreset } from '../../../packages/client/src/lib/accessibility/resolve-accent-preset';
import { resolveFontSize } from '../../../packages/client/src/lib/accessibility/resolve-font-size';

describe('colour-blind-safe accent presets', () => {
  test('every preset is an Okabe-Ito hex, custom is null', () => {
    expect(ACCENT_PRESETS.custom).toBeNull();
    const colours = Object.values(ACCENT_PRESETS).filter(Boolean);
    expect(colours).toHaveLength(6);
    for (const colour of colours) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(colours).size).toBe(colours.length);
  });
  test('resolve returns the preset colour, junk/custom null', () => {
    expect(resolveAccentPreset('okabe-blue')).toBe('#0072b2');
    expect(resolveAccentPreset('okabe-vermillion')).toBe('#d55e00');
    expect(resolveAccentPreset('custom')).toBeNull();
    expect(resolveAccentPreset('neon')).toBeNull();
    expect(resolveAccentPreset(undefined)).toBeNull();
    expect(resolveAccentPreset(42)).toBeNull();
  });
});

describe('font size floor', () => {
  test('floor raises, never lowers', () => {
    expect(resolveFontSize(14, 11)).toBe(14);
    expect(resolveFontSize(12, 16)).toBe(16);
    expect(resolveFontSize(18, 16)).toBe(18);
  });
  test('junk resolves to stock size and no-op floor', () => {
    expect(resolveFontSize(undefined, undefined)).toBe(14);
    expect(resolveFontSize('14', '16')).toBe(14);
    expect(resolveFontSize(Number.NaN, Number.NaN)).toBe(14);
    expect(resolveFontSize(12, undefined)).toBe(12);
  });
  test('clamps extremes', () => {
    expect(resolveFontSize(999, 11)).toBe(24);
    expect(resolveFontSize(14, 999)).toBe(24);
    expect(resolveFontSize(14.6, 11)).toBe(15);
  });
});
