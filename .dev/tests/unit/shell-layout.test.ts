import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import {
  defaultShellLayout,
  findShellElementInstance,
  isShellRegionHidden,
  parseShellLayout,
  removeShellInstance,
  SHELL_ELEMENTS,
  withShellRegionVisibility,
  withShellRegionVisible,
} from '@/lib/shell-layout';
import schemaJsonYaml from '../../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

describe('shell element context actions', () => {
  test('removeShellInstance removes exactly that instance', () => {
    const config = defaultShellLayout();
    const found = findShellElementInstance(config, 'clock');
    const target = findShellElementInstance(config, 'omnibar');
    expect(found).toBeNull();
    expect(target).not.toBeNull();
    const next = removeShellInstance(config, target?.instance.instanceId ?? '');
    expect(findShellElementInstance(next, 'omnibar')).toBeNull();
    expect(findShellElementInstance(next, 'menubar')).not.toBeNull();
    // Original config untouched (pure).
    expect(findShellElementInstance(config, 'omnibar')).not.toBeNull();
  });

  test('every Configure… settings key exists in settings.yaml', () => {
    const keys = new Set(
      (schemaJson as { sections: { fields: { key: string }[] }[] }).sections.flatMap((section) =>
        section.fields.map((field) => field.key),
      ),
    );
    for (const def of SHELL_ELEMENTS) {
      for (const key of def.settingsKeys ?? []) {
        expect(keys.has(key)).toBe(true);
      }
    }
  });
});

describe('customize layout', () => {
  test('withShellRegionVisible hides/shows a bar, pure and idempotent', () => {
    const config = defaultShellLayout();
    expect(isShellRegionHidden(config, 'titlebar')).toBe(false);
    const shown = withShellRegionVisible(config, 'titlebar', true);
    expect(isShellRegionHidden(shown, 'titlebar')).toBe(false);
    expect(shown.hiddenRegions).toBeUndefined();
    const hidden = withShellRegionVisible(shown, 'statusbar', false);
    const hiddenAgain = withShellRegionVisible(hidden, 'statusbar', false);
    expect(hiddenAgain.hiddenRegions).toEqual(['statusbar']);
    // Original config untouched (pure).
    expect(isShellRegionHidden(config, 'statusbar')).toBe(false);
  });

  test('Dockflow default shows titlebar, status bar and sidebar', () => {
    const config = defaultShellLayout();
    expect(config.hiddenRegions).toBeUndefined();
    for (const region of ['titlebar', 'statusbar', 'sidebar'] as const) {
      expect(isShellRegionHidden(config, region)).toBe(false);
    }
  });

  test('withShellRegionVisibility applies explicit choices only', () => {
    const config = withShellRegionVisible(defaultShellLayout(), 'titlebar', false);
    // Absent choice keeps stored state; explicit true unhides.
    expect(isShellRegionHidden(withShellRegionVisibility(config, {}), 'titlebar')).toBe(true);
    expect(
      isShellRegionHidden(withShellRegionVisibility(config, { titlebar: true }), 'titlebar'),
    ).toBe(false);
    const windows = withShellRegionVisibility(defaultShellLayout(), {
      titlebar: false,
      statusbar: false,
      sidebar: false,
    });
    expect(windows.hiddenRegions).toEqual(['titlebar', 'statusbar', 'sidebar']);
  });

  test('global toolbar lives in the second bar below the titlebar', () => {
    const config = defaultShellLayout();
    const ids = (config.regions.titlebar ?? []).map((instance) => instance.elementId);
    expect(ids.indexOf('separator')).toBeLessThan(ids.indexOf('omnibar'));
    expect(ids).toEqual([
      'menubar',
      'repo-selector',
      'separator',
      'omnibar',
      'app-version',
      'layout-controls',
    ]);
    expect((config.regions.toolbar ?? []).map((instance) => instance.elementId)).toEqual([
      'toolbar-actions',
    ]);
  });

  test('layout-controls is in the default layout and migrated into v7 layouts', () => {
    expect(findShellElementInstance(defaultShellLayout(), 'layout-controls')?.region).toBe(
      'titlebar',
    );
    const v7 = {
      version: 7,
      regions: { titlebar: [], statusbar: [], sidebar: [] },
    };
    const parsed = parseShellLayout(v7);
    expect(parsed?.version).toBe(11);
    expect(parsed && findShellElementInstance(parsed, 'layout-controls')).not.toBeNull();
    // A v9 layout without it (user removed it) stays without it.
    const removed = parseShellLayout({ ...v7, version: 9 });
    expect(removed && findShellElementInstance(removed, 'layout-controls')).toBeNull();
  });
});
