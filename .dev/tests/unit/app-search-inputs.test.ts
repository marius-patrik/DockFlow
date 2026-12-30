import { describe, expect, test } from 'bun:test';
import { appSearchInputVisible } from '@dockflow/lib/app-search-input-visible';
import { resolveAppSearchInputsMode } from '@dockflow/lib/resolve-app-search-inputs';

describe('app search inputs preference', () => {
  test('always shows app inputs with the omnibar placed (both)', () => {
    expect(appSearchInputVisible('always', true)).toBe(true);
    expect(appSearchInputVisible('always', false)).toBe(true);
  });
  test('auto follows omnibar visibility, never hides', () => {
    expect(appSearchInputVisible('auto', true)).toBe(false);
    expect(appSearchInputVisible('auto', false)).toBe(true);
    expect(appSearchInputVisible('never', false)).toBe(false);
  });
  test('unknown values resolve to auto', () => {
    expect(resolveAppSearchInputsMode('always')).toBe('always');
    expect(resolveAppSearchInputsMode(undefined)).toBe('auto');
    expect(resolveAppSearchInputsMode('bogus')).toBe('auto');
  });
});
