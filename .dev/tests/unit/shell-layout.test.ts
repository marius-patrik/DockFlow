import { describe, expect, test } from 'bun:test';
import { SHELL_ELEMENTS as LIB_SHELL_ELEMENTS } from '@dockflow/lib/shell-layout';
import { instanceStyle } from '@/components/ShellLayout-instance-style';
import { parseYaml } from '@/lib/parse-yaml';
import {
  createShellInstance,
  defaultShellLayout,
  findShellElementInstance,
  isFlexibleShellElement,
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

  test('app-version readout is canonically non-shrinking, stored layouts included (#1853)', () => {
    const def = SHELL_ELEMENTS.find((entry) => entry.id === 'app-version');
    expect(def?.defaultFlexShrink).toBe(0);
    const placed = findShellElementInstance(defaultShellLayout(), 'app-version');
    expect(placed?.instance.flexShrink).toBe(0);
    // A layout stored before the declaration carries flexShrink: 1;
    // parsing derives the canonical floor instead of truncating.
    const stored = parseShellLayout({
      version: 9,
      regions: {
        titlebar: [{ instanceId: 'app-version@titlebar', elementId: 'app-version', flexShrink: 1 }],
        statusbar: [],
        sidebar: [],
      },
    });
    expect(stored && findShellElementInstance(stored, 'app-version')?.instance.flexShrink).toBe(0);
  });
});

describe('bar width-pressure contract (#1854)', () => {
  // The complete flexible-absorber set: content designed to give up
  // width. Everything else is fixed-content and keeps its intrinsic
  // width, so a new element is non-truncating by default.
  const flexible = [
    'command-centre',
    'file-tree',
    'omnibar',
    'spacer',
    'toolbar-actions',
    'window-title',
  ];

  test('registry declares exactly the flexible absorbers, both copies agreeing', () => {
    const declared = (elements: typeof SHELL_ELEMENTS) =>
      elements
        .filter((def) => (def.defaultFlexShrink ?? 0) > 0)
        .map((def) => def.id)
        .sort();
    expect(declared(SHELL_ELEMENTS)).toEqual(flexible);
    expect(declared(LIB_SHELL_ELEMENTS)).toEqual(flexible);
    for (const id of ['menubar', 'repo-selector', 'app-version', 'clock', 'label']) {
      expect(isFlexibleShellElement(id)).toBe(false);
    }
  });

  test('created and default instances derive shrink from the registry', () => {
    expect(createShellInstance('app-version', 'titlebar').flexShrink).toBe(0);
    expect(createShellInstance('repo-selector', 'titlebar').flexShrink).toBe(0);
    expect(createShellInstance('omnibar', 'titlebar').flexShrink).toBe(1);
    const titlebar = defaultShellLayout().regions.titlebar;
    for (const instance of titlebar) {
      expect(instance.flexShrink).toBe(isFlexibleShellElement(instance.elementId) ? 1 : 0);
    }
  });

  test('stored layouts cannot reintroduce truncation for fixed content', () => {
    const stored = parseShellLayout({
      version: 9,
      regions: {
        titlebar: [
          { instanceId: 'menubar@titlebar', elementId: 'menubar', flexShrink: 1 },
          { instanceId: 'repo@titlebar', elementId: 'repo-selector', flexShrink: 1 },
          { instanceId: 'version@titlebar', elementId: 'app-version', flexShrink: 1 },
          { instanceId: 'omnibar@titlebar', elementId: 'omnibar', flexShrink: 0.5 },
        ],
        statusbar: [],
        sidebar: [],
      },
    });
    expect(stored && findShellElementInstance(stored, 'menubar')?.instance.flexShrink).toBe(0);
    expect(stored && findShellElementInstance(stored, 'repo-selector')?.instance.flexShrink).toBe(
      0,
    );
    expect(stored && findShellElementInstance(stored, 'app-version')?.instance.flexShrink).toBe(0);
    // A flexible absorber keeps its stored, user-chosen shrink.
    expect(stored && findShellElementInstance(stored, 'omnibar')?.instance.flexShrink).toBe(0.5);
  });

  test('instanceStyle floors fixed content and lets absorbers shrink', () => {
    const fixed = instanceStyle(
      { instanceId: 'v', elementId: 'app-version', flexGrow: 0, flexShrink: 1 },
      'titlebar',
    );
    expect(fixed.flexShrink).toBe(0);
    expect(fixed.minWidth).toBeUndefined();
    const absorber = instanceStyle(
      { instanceId: 'o', elementId: 'omnibar', flexGrow: 1, flexShrink: 1 },
      'titlebar',
    );
    expect(absorber.flexShrink).toBe(1);
    expect(absorber.minWidth).toBe(0);
    // Sidebar cross axis still truncates column content.
    const sidebar = instanceStyle(
      { instanceId: 'a', elementId: 'account-menu', flexGrow: 0, flexShrink: 1 },
      'sidebar',
    );
    expect(sidebar.flexShrink).toBe(0);
    expect(sidebar.minWidth).toBe(0);
  });
});
