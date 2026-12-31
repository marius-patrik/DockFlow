import { describe, expect, test } from 'bun:test';
import {
  DENSITY_SURFACES,
  resolveSurfaceDensity,
} from '../../../packages/client/src/lib/density/resolve-surface-density';
import { surfaceDensityKey } from '../../../packages/client/src/lib/density/surface-density-key';

describe('resolveSurfaceDensity', () => {
  test('keeps the three densities', () => {
    expect(resolveSurfaceDensity('compact')).toBe('compact');
    expect(resolveSurfaceDensity('comfortable')).toBe('comfortable');
    expect(resolveSurfaceDensity('spacious')).toBe('spacious');
  });

  test('inherit and junk fall back to inherit', () => {
    expect(resolveSurfaceDensity('inherit')).toBe('inherit');
    expect(resolveSurfaceDensity('default')).toBe('inherit');
    expect(resolveSurfaceDensity(undefined)).toBe('inherit');
    expect(resolveSurfaceDensity(null)).toBe('inherit');
    expect(resolveSurfaceDensity(42)).toBe('inherit');
    expect(resolveSurfaceDensity({})).toBe('inherit');
  });

  test('surface keys match the settings schema', () => {
    expect(DENSITY_SURFACES.map(surfaceDensityKey)).toEqual([
      'appearance.densityChrome',
      'appearance.densityLists',
      'appearance.densityForms',
      'appearance.densityChat',
    ]);
  });
});
