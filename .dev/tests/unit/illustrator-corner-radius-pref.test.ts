import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { vectorCornerRadius } from '../../../plugins/vector/functions/illustrator/preferences';

describe('vector corner-radius preference', () => {
  test('catalogue default keeps the stock new-shape radius', () => {
    const prefs = defaultVectorPreferences();
    expect(prefs.general.cornerRadius).toBe(9);
    expect(vectorCornerRadius(prefs)).toBe(16);
    expect(vectorCornerRadius(prefs, 24)).toBe(24);
  });

  test('non-default preference wins, including zero', () => {
    const prefs = defaultVectorPreferences();
    prefs.general.cornerRadius = 32;
    expect(vectorCornerRadius(prefs)).toBe(32);
    prefs.general.cornerRadius = 0;
    expect(vectorCornerRadius(prefs)).toBe(0);
  });

  test('values clamp to the catalogue range and junk falls back to stock', () => {
    const prefs = defaultVectorPreferences();
    prefs.general.cornerRadius = 999;
    expect(vectorCornerRadius(prefs)).toBe(200);
    prefs.general.cornerRadius = -5;
    expect(vectorCornerRadius(prefs)).toBe(0);
    prefs.general.cornerRadius = Number.NaN;
    expect(vectorCornerRadius(prefs)).toBe(16);
  });
});
