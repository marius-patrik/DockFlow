import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { emptyWorkspaceReservesTabBarTop } from '../../../packages/client/src/lib/tab-bar-visibility/resolve-empty-workspace-top-reserve';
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

describe('emptyWorkspaceReservesTabBarTop', () => {
  test('stock always/top reserves the header height', () => {
    expect(
      emptyWorkspaceReservesTabBarTop({ tabBarVisibility: 'always', tabBarPosition: 'top' }),
    ).toBe(true);
    expect(
      emptyWorkspaceReservesTabBarTop({ tabBarVisibility: undefined, tabBarPosition: undefined }),
    ).toBe(true);
  });

  test('auto-hide-empty reserves nothing (no phantom header gap)', () => {
    expect(
      emptyWorkspaceReservesTabBarTop({
        tabBarVisibility: 'auto-hide-empty',
        tabBarPosition: 'top',
      }),
    ).toBe(false);
  });

  test('a non-top tab bar never reserves top height', () => {
    for (const tabBarPosition of ['bottom', 'left', 'right']) {
      expect(emptyWorkspaceReservesTabBarTop({ tabBarVisibility: 'always', tabBarPosition })).toBe(
        false,
      );
    }
  });

  test('Windows and macOS profile data hide the empty main tab bar', () => {
    for (const profile of ['windows', 'macos']) {
      const layout = readFileSync(`.data/resourcepacks/${profile}/profiles/layout.yaml`, 'utf8');
      expect(layout).toContain('appearance.tabBarVisibility: auto-hide-empty');
      const layoutDoc = readFileSync(
        `.data/resourcepacks/${profile}/layouts/${profile}.json`,
        'utf8',
      );
      expect(layoutDoc).toContain('"appearance.tabBarVisibility": "auto-hide-empty"');
    }
  });
});
