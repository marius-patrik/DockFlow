import { describe, expect, test } from 'bun:test';
import { defaultShellLayout, parseShellLayout } from '@/lib/shell-layout';
import { resolveChevronAction } from '@/lib/shell-sidebar/resolve-chevron-action';
import {
  EMPTY_PROFILE_STATE,
  expandedProfileStack,
  resolveStack,
  SCHEMA_DEFAULTS,
} from '@/lib/theme-stack';

/**
 * Dockflow layout (2026-12-29 00:52): titlebar menubar, repo
 * selector, separator, omnibar (location selector + chevron inside
 * it), global toolbar, version, layout controls; host selector in
 * the account menu at the sidebar bottom; sidebar right, expanded.
 * Every note is adjustable: shell elements move/remove, placements
 * and collapse mode are settings.
 */
describe('default Dockflow layout', () => {
  test('seed matches the screenshot arrangement', () => {
    const config = defaultShellLayout();
    const ids = (region: 'titlebar' | 'toolbar' | 'statusbar' | 'sidebar') =>
      config.regions[region].map((instance) => instance.elementId);
    expect(ids('titlebar')).toEqual([
      'menubar',
      'repo-selector',
      'separator',
      'omnibar',
      'app-version',
      'layout-controls',
    ]);
    expect(ids('toolbar')).toEqual(['toolbar-actions']);
    expect(ids('statusbar')).toEqual([
      'git-status',
      'setup-status',
      'sync-status',
      'clipboard-button',
      'secondary-panel-toggle',
      'secondary-sidebar-toggle',
      'sidebar-toggle',
    ]);
    expect(ids('sidebar')).toEqual(['pinned-list', 'file-tree', 'account-menu']);
  });

  test('Dockflow profile: inset bars, sidebar collapsed hidden, items icon left', () => {
    // The Dockflow profile is the defaults: its layers carry only the
    // non-schema extras, so these values resolve from the schema
    // defaults under the resolved stack, not from restated layer data.
    const resolved = {
      ...SCHEMA_DEFAULTS,
      ...resolveStack({
        ...EMPTY_PROFILE_STATE,
        stack: expandedProfileStack(EMPTY_PROFILE_STATE, 'dockflow'),
      }),
    };
    expect(resolved['appearance.titlebarPlacement']).toBe('inset');
    expect(resolved['appearance.statusbarPlacement']).toBe('inset');
    expect(resolved['appearance.sidebarPosition']).toBe('right');
    expect(resolved['appearance.sidebarCollapsed']).toBe(false);
    expect(resolved['appearance.sidebarCollapseMode']).toBe('hidden');
    expect(resolved['general.locationSwitcherIconPosition']).toBe('left');
    expect(resolved['appearance.tabBarVisibility']).toBe('auto-hide-empty');
    expect(resolved['appearance.toolbarVisible']).toBe(true);
  });

  test('chevrons resolve decorative through the action resolver', () => {
    expect(resolveChevronAction('none')).toBe('none');
    expect(resolveChevronAction(undefined)).toBe('none');
  });

  test('v8 layouts migrate: host/location leave the bar, omnibar to titlebar', () => {
    const migrated = parseShellLayout({
      version: 8,
      regions: {
        titlebar: [
          { instanceId: 'menubar@titlebar', elementId: 'menubar' },
          { instanceId: 'toolbar-actions@titlebar', elementId: 'toolbar-actions' },
        ],
        statusbar: [
          { instanceId: 'host-switcher@statusbar', elementId: 'host-switcher' },
          { instanceId: 'repo-selector@statusbar', elementId: 'repo-selector' },
          { instanceId: 'location-switcher@statusbar', elementId: 'location-switcher' },
          { instanceId: 'omnibar@statusbar', elementId: 'omnibar' },
        ],
        sidebar: [{ instanceId: 'account-menu@sidebar', elementId: 'account-menu' }],
      },
    });
    const ids = (region: 'titlebar' | 'toolbar' | 'statusbar' | 'sidebar') =>
      migrated?.regions[region].map((instance) => instance.elementId);
    expect(migrated?.version).toBe(11);
    expect(ids('titlebar')).toEqual([
      'menubar',
      'repo-selector',
      'separator',
      'omnibar',
      'toolbar-actions',
    ]);
    expect(
      ids('statusbar')?.filter((id) => id === 'host-switcher' || id === 'location-switcher'),
    ).toEqual([]);
  });
});
