import { describe, expect, test } from 'bun:test';
import {
  buildProfileDiff,
  type ProfileDiffLayer,
} from '../../../packages/client/src/lib/profile-diff/build-profile-diff';
import { formatDiffValue } from '../../../packages/client/src/lib/profile-diff/format-diff-value';
import {
  BUILTIN_PROFILES,
  PROFILE_EXTRA_DEFAULTS,
  parseProfileFolder,
  profileFolderFiles,
  profileFromFiles,
  SCHEMA_DEFAULTS,
  THEME_MANAGED_KEYS,
} from '../../../packages/client/src/lib/theme-stack';

const layer = (
  profileId: string,
  kind: string,
  settings: Record<string, unknown>,
): ProfileDiffLayer => ({ profileId, kind, label: `${profileId} ${kind}`, settings });

const defaults = { 'appearance.density': 'comfortable', 'general.pinnedDockSize': 48 };

describe('buildProfileDiff', () => {
  test('net diff vs defaults, sorted, default-equal keys excluded', () => {
    const diff = buildProfileDiff(
      [
        layer('a', 'layout', {
          'general.pinnedDockSize': 64,
          'appearance.density': 'comfortable',
        }),
      ],
      defaults,
    );
    expect(diff.map((entry) => entry.key)).toEqual(['general.pinnedDockSize']);
    expect(diff[0]?.defaultValue).toBe(48);
    expect(diff[0]?.value).toBe(64);
  });

  test('later layer wins; contributions keep the override history', () => {
    const diff = buildProfileDiff(
      [
        layer('a', 'layout', { 'appearance.density': 'compact' }),
        layer('b', 'layout', { 'appearance.density': 'spacious' }),
      ],
      defaults,
    );
    expect(diff).toHaveLength(1);
    expect(diff[0]?.value).toBe('spacious');
    expect(diff[0]?.contributions.map((c) => c.profileId)).toEqual(['a', 'b']);
  });

  test('a later layer returning a key to the default drops it', () => {
    const diff = buildProfileDiff(
      [
        layer('a', 'layout', { 'appearance.density': 'compact' }),
        layer('b', 'layout', { 'appearance.density': 'comfortable' }),
      ],
      defaults,
    );
    expect(diff).toEqual([]);
  });

  test('theme vars diff per mode per variable; preset included', () => {
    const diff = buildProfileDiff(
      [
        layer('a', 'color', {
          'appearance.themeVars': {
            preset: 'custom',
            dark: { '--background': '#000', '--foreground': '#fff' },
            light: { '--background': '#eee' },
          },
        }),
        layer('b', 'color', {
          'appearance.themeVars': { dark: { '--background': '#111' } },
        }),
      ],
      defaults,
    );
    expect(diff.map((entry) => entry.key)).toEqual([
      'appearance.themeVars.dark.--background',
      'appearance.themeVars.dark.--foreground',
      'appearance.themeVars.light.--background',
      'appearance.themeVars.preset',
    ]);
    const background = diff[0];
    expect(background?.value).toBe('#111');
    expect(background?.defaultValue).toBeUndefined();
    expect(background?.contributions).toHaveLength(2);
  });

  test('icon mappings and context menu diff per target', () => {
    const diff = buildProfileDiff(
      [
        layer('a', 'ui-icons', { 'appearance.panelIconMappings': { files: 'folder' } }),
        layer('a', 'context-menu', {
          'general.contextMenu': {
            version: 1,
            targets: { tab: { hidden: ['tab.close'] } },
            customActions: [{ id: 'x' }],
          },
        }),
      ],
      defaults,
    );
    expect(diff.map((entry) => entry.key)).toEqual([
      'appearance.panelIconMappings.files',
      'general.contextMenu.customActions',
      'general.contextMenu.targets.tab',
    ]);
  });

  test('empty layers and undefined values change nothing', () => {
    expect(buildProfileDiff([], defaults)).toEqual([]);
    expect(
      buildProfileDiff([layer('a', 'layout', { 'appearance.density': undefined })], defaults),
    ).toEqual([]);
  });

  test('the Dockflow profile is the defaults: empty diff', () => {
    const dockflow = BUILTIN_PROFILES.find((profile) => profile.manifest.id === 'dockflow');
    if (!dockflow) throw new Error('dockflow profile missing');
    const layers = dockflow.manifest.stack.flatMap((kind) => {
      const doc = dockflow.layers[kind];
      return doc ? [{ profileId: 'dockflow', kind, label: doc.label, settings: doc.settings }] : [];
    });
    const diff = buildProfileDiff(layers, { ...SCHEMA_DEFAULTS, ...PROFILE_EXTRA_DEFAULTS });
    expect(diff).toEqual([]);
  });
});

describe('formatDiffValue', () => {
  test('strings bare, absent as dash, structures as JSON', () => {
    expect(formatDiffValue('compact')).toBe('compact');
    expect(formatDiffValue('')).toBe('""');
    expect(formatDiffValue(undefined)).toBe('—');
    expect(formatDiffValue(null)).toBe('null');
    expect(formatDiffValue(false)).toBe('false');
    expect(formatDiffValue(['a', 'b'])).toBe('["a","b"]');
    expect(formatDiffValue({ x: 1 })).toBe('{"x":1}');
  });
});

describe('profile export completeness (§W)', () => {
  const dockRailKeys = [
    'general.pinnedPlacement',
    'general.pinnedPanels',
    'general.activityBarSide',
    'general.activityBarAlign',
    'general.activityBarStartButton',
    'general.activityBarLabels',
    'general.pinnedDockPosition',
    'general.pinnedDockAlign',
    'general.pinnedDockOffset',
    'general.pinnedDockSize',
    'general.pinnedDockMagnification',
    'general.pinnedDockMagnificationScale',
    'general.pinnedDockAutoHide',
    'general.pinnedDockShowLabels',
    'general.pinnedDockRunningIndicator',
    'general.pinnedDockShowSettings',
  ] as const;

  test('every dock/rail key is theme-managed, so profiles carry it', () => {
    const managed = new Set(THEME_MANAGED_KEYS);
    for (const key of dockRailKeys) expect(managed.has(key)).toBe(true);
  });

  test('export round-trips dock/rail settings and theme vars', () => {
    const layout: Record<string, unknown> = {
      'general.pinnedPlacement': 'dock-floating',
      'general.pinnedDockPosition': 'left',
      'general.pinnedDockSize': 72,
      'general.pinnedDockMagnification': true,
      'general.activityBarSide': 'right',
      'general.activityBarAlign': 'center',
    };
    const profile = parseProfileFolder({
      manifest: { id: 'docky', label: 'Docky', stack: ['layout', 'color'] },
      layers: {
        layout: { kind: 'layout', label: 'Docky layout', settings: layout },
        color: {
          kind: 'color',
          label: 'Docky colour',
          settings: { 'appearance.themeVars': { dark: { '--dock-background': '#123456' } } },
        },
      },
    });
    if (!profile) throw new Error('profile did not parse');
    const imported = profileFromFiles(profileFolderFiles(profile));
    expect(imported?.layers.layout?.settings).toEqual(layout);
    expect(imported?.layers.color?.settings).toEqual({
      'appearance.themeVars': { dark: { '--dock-background': '#123456' } },
    });
  });
});

describe('buildProfileDiff merged-key defaults', () => {
  test('a layer restating a default subkey is not a diff', () => {
    const diff = buildProfileDiff(
      [
        layer('a', 'color', {
          'appearance.themeVars': { dark: { '--background': '#000000', '--foreground': '#fff' } },
          'appearance.panelIconMappings': { files: 'folder', search: 'zoom' },
        }),
      ],
      {
        'appearance.themeVars': { dark: { '--background': '#000000' } },
        'appearance.panelIconMappings': { files: 'folder' },
      },
    );
    expect(diff.map((entry) => entry.key)).toEqual([
      'appearance.panelIconMappings.search',
      'appearance.themeVars.dark.--foreground',
    ]);
  });

  test('clearing custom actions diffs; already-empty does not', () => {
    const clearing = layer('a', 'context-menu', {
      'general.contextMenu': { targets: {}, customActions: [] },
    });
    expect(
      buildProfileDiff([clearing], {
        'general.contextMenu': { customActions: [{ id: 'x' }] },
      }).map((entry) => entry.key),
    ).toEqual(['general.contextMenu.customActions']);
    expect(buildProfileDiff([clearing], { 'general.contextMenu': { customActions: [] } })).toEqual(
      [],
    );
  });

  test('object values compare key-order-insensitively', () => {
    expect(
      buildProfileDiff([layer('a', 'layout', { 'general.shellLayout': { a: 1, b: 2 } })], {
        'general.shellLayout': { b: 2, a: 1 },
      }),
    ).toEqual([]);
  });

  test('a non-record merged value diffs as the whole key', () => {
    const diff = buildProfileDiff([layer('a', 'color', { 'appearance.themeVars': 'oled' })], {
      'appearance.themeVars': {},
    });
    expect(diff.map((entry) => [entry.key, entry.value])).toEqual([
      ['appearance.themeVars', 'oled'],
    ]);
  });
});
