import { describe, expect, test } from 'bun:test';
import { resolveTabBarVisibility } from '../../../packages/client/src/lib/tab-bar-visibility/resolve-tab-bar-visibility';

describe('resolveTabBarVisibility', () => {
  test('auto-hide-empty passes through', () => {
    expect(resolveTabBarVisibility('auto-hide-empty')).toBe('auto-hide-empty');
  });

  test('always and junk resolve to always', () => {
    expect(resolveTabBarVisibility('always')).toBe('always');
    expect(resolveTabBarVisibility(undefined)).toBe('always');
    expect(resolveTabBarVisibility('hidden')).toBe('always');
    expect(resolveTabBarVisibility(42)).toBe('always');
  });
});
