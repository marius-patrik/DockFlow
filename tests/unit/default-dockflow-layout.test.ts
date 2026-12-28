import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { defaultShellLayout } from '@/lib/shell-layout';
import { resolveChevronAction } from '@/lib/shell-sidebar/resolve-chevron-action';

/**
 * Screenshot default (Patrik 2026-12-28 15:41): menubar left, version +
 * toolbar + account right in the (inset) titlebar; host > repo >
 * location, omnibar, layout toggles in the (inset) status bar; sidebar
 * right, collapsed completely with no leftover icons. Every note is
 * adjustable: shell elements move/remove, placements and collapse mode
 * are settings, chevron action is inspector-editable.
 */
describe('default Dockflow layout', () => {
  test('seed matches the screenshot arrangement', () => {
    const config = defaultShellLayout();
    const ids = (region: 'titlebar' | 'statusbar' | 'sidebar') =>
      config.regions[region].map((instance) => instance.elementId);
    expect(ids('titlebar')).toEqual([
      'window-controls',
      'window-title',
      'menubar',
      'window-title',
      'spacer',
      'app-version',
      'toolbar-actions',
      'account-menu',
    ]);
    expect(ids('statusbar').slice(0, 6)).toEqual([
      'host-switcher',
      'chevron-right',
      'repo-selector',
      'chevron-right',
      'location-switcher',
      'omnibar',
    ]);
    expect(ids('sidebar')).toEqual(['pinned-list', 'file-tree']);
    // Chevrons decorative only — never collapse.
    for (const instance of config.regions.statusbar) {
      if (instance.elementId.startsWith('chevron-')) {
        expect(instance.props?.action).toBe('none');
      }
    }
  });

  test('Dockflow profile: inset bars, sidebar collapsed hidden, items icon left', () => {
    const doc = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/dockflow/profiles/layout.yaml', 'utf8'),
    );
    expect(doc.settings['appearance.titlebarPlacement']).toBe('inset');
    expect(doc.settings['appearance.statusbarPlacement']).toBe('inset');
    expect(doc.settings['appearance.sidebarPosition']).toBe('right');
    expect(doc.settings['appearance.sidebarCollapsed']).toBe(true);
    expect(doc.settings['appearance.sidebarCollapseMode']).toBe('hidden');
    expect(doc.settings['general.locationSwitcherIconPosition']).toBe('left');
  });

  test('default chevrons resolve decorative through the action resolver', () => {
    const config = defaultShellLayout();
    const chevrons = Object.values(config.regions)
      .flat()
      .filter((instance) => instance.elementId.startsWith('chevron-'));
    expect(chevrons.length).toBeGreaterThan(0);
    for (const instance of chevrons) {
      expect(resolveChevronAction(instance.props?.action)).toBe('none');
    }
    expect(resolveChevronAction(undefined)).toBe('none');
  });
});
