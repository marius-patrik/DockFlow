import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { emptyWorkspaceReservesTabBarTop } from '../../../packages/client/src/lib/tab-bar-visibility/resolve-empty-workspace-top-reserve';
import { resolveTabBarVisibility } from '../../../packages/client/src/lib/tab-bar-visibility/resolve-tab-bar-visibility';

describe('resolveTabBarVisibility', () => {
  test('auto-hide-empty passes through', () => {
    expect(resolveTabBarVisibility('auto-hide-empty')).toBe('auto-hide-empty');
  });

  test('always passes through; junk resolves to the canonical default', () => {
    expect(resolveTabBarVisibility('always')).toBe('always');
    expect(resolveTabBarVisibility(undefined)).toBe('auto-hide-empty');
    expect(resolveTabBarVisibility('hidden')).toBe('auto-hide-empty');
    expect(resolveTabBarVisibility(42)).toBe('auto-hide-empty');
  });
});

describe('emptyWorkspaceReservesTabBarTop', () => {
  test('always/top reserves the header height; stock default reserves nothing', () => {
    expect(
      emptyWorkspaceReservesTabBarTop({ tabBarVisibility: 'always', tabBarPosition: 'top' }),
    ).toBe(true);
    expect(
      emptyWorkspaceReservesTabBarTop({ tabBarVisibility: undefined, tabBarPosition: undefined }),
    ).toBe(false);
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

  test('Dockflow, Windows and macOS profiles hide the empty main tab bar', () => {
    for (const profile of ['dockflow', 'windows', 'macos']) {
      const layout = parseYaml<{ settings: Record<string, unknown> }>(
        readFileSync(`.data/resourcepacks/${profile}/profiles/layout.yaml`, 'utf8'),
      );
      // The Dockflow profile is the defaults, so its layers do not
      // restate the canonical default; it resolves through
      // resolveTabBarVisibility. Windows/macOS carry it explicitly.
      expect(resolveTabBarVisibility(layout.settings['appearance.tabBarVisibility'])).toBe(
        'auto-hide-empty',
      );
      if (profile !== 'dockflow') {
        expect(layout.settings['appearance.tabBarVisibility']).toBe('auto-hide-empty');
      }
    }
  });
});
