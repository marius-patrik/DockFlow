import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { resolveDockRecents } from '@/lib/dock-recents/resolve-dock-recents';
import { resolveDockSeparators } from '@/lib/dock-recents/resolve-dock-separators';
import { resolveTaskbarLabelsMode } from '@/lib/dock-recents/resolve-taskbar-labels-mode';
import { taskbarLabelsVisible } from '@/lib/dock-recents/taskbar-labels-visible';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { DockSeparator } from '../../../packages/client/src/components/PinnedApps/dock-separator';

describe('resolveDockRecents', () => {
  test('open unpinned in MRU order, then open order, capped', () => {
    expect(
      resolveDockRecents({
        pinned: ['files', 'git'],
        open: ['files', 'agent', 'music', 'video', 'git'],
        mru: ['video', 'files', 'agent'],
        count: 3,
      }),
    ).toEqual(['video', 'agent', 'music']);
    expect(resolveDockRecents({ pinned: [], open: ['a', 'b', 'c'], mru: [], count: 2 })).toEqual([
      'a',
      'b',
    ]);
  });
  test('count clamps and junk defaults', () => {
    const base = { pinned: [], open: ['a', 'b', 'c', 'd'], mru: [] };
    expect(resolveDockRecents({ ...base, count: 0 })).toEqual([]);
    expect(resolveDockRecents({ ...base, count: -5 })).toEqual([]);
    expect(resolveDockRecents({ ...base, count: 99 })).toHaveLength(4);
    expect(resolveDockRecents({ ...base, count: 'x' })).toHaveLength(3);
    expect(resolveDockRecents({ ...base, count: 1.9 })).toEqual(['a']);
  });
  test('closed and duplicate MRU entries are skipped', () => {
    expect(
      resolveDockRecents({
        pinned: [],
        open: ['a'],
        mru: ['gone', 'a', 'a'],
        count: 3,
      }),
    ).toEqual(['a']);
  });
});

describe('resolveDockSeparators', () => {
  test('stock default is the old single settings separator', () => {
    expect(
      resolveDockSeparators({ placement: undefined, hasRecents: false, showSettings: true }),
    ).toEqual({ beforeRecents: false, beforeSettings: true });
    expect(
      resolveDockSeparators({ placement: 'junk', hasRecents: true, showSettings: true }),
    ).toEqual({ beforeRecents: false, beforeSettings: true });
  });
  test('placement matrix respects section visibility', () => {
    expect(
      resolveDockSeparators({ placement: 'both', hasRecents: true, showSettings: true }),
    ).toEqual({ beforeRecents: true, beforeSettings: true });
    expect(
      resolveDockSeparators({ placement: 'both', hasRecents: false, showSettings: false }),
    ).toEqual({ beforeRecents: false, beforeSettings: false });
    expect(
      resolveDockSeparators({ placement: 'before-recents', hasRecents: true, showSettings: true }),
    ).toEqual({ beforeRecents: true, beforeSettings: false });
    expect(
      resolveDockSeparators({ placement: 'none', hasRecents: true, showSettings: true }),
    ).toEqual({ beforeRecents: false, beforeSettings: false });
  });
});

describe('DockSeparator', () => {
  test('renders a marked, aria-hidden divider in both orientations', () => {
    const horizontal = renderToString(createElement(DockSeparator, { horizontal: true }));
    expect(horizontal).toContain('data-dock-separator=""');
    expect(horizontal).toContain('aria-hidden="true"');
    expect(horizontal).toContain('width:1px');
    const vertical = renderToString(createElement(DockSeparator, { horizontal: false }));
    expect(vertical).toContain('data-dock-separator=""');
    expect(vertical).toContain('height:1px');
  });
});

describe('taskbar labels', () => {
  test('legacy booleans and junk resolve', () => {
    expect(resolveTaskbarLabelsMode(true)).toBe('always');
    expect(resolveTaskbarLabelsMode(false)).toBe('never');
    expect(resolveTaskbarLabelsMode('when-full')).toBe('when-full');
    expect(resolveTaskbarLabelsMode('junk')).toBe('never');
    expect(resolveTaskbarLabelsMode(undefined)).toBe('never');
  });
  test('when-full shows labels until the bar fills', () => {
    const base = { mode: 'when-full', itemCount: 5, labelledPitch: 100, reservedWidth: 200 };
    expect(taskbarLabelsVisible({ ...base, availableWidth: 700 })).toBe(true);
    expect(taskbarLabelsVisible({ ...base, availableWidth: 699 })).toBe(false);
    expect(taskbarLabelsVisible({ ...base, availableWidth: 0 })).toBe(true);
    expect(taskbarLabelsVisible({ mode: 'always', itemCount: 99, availableWidth: 10 })).toBe(true);
    expect(taskbarLabelsVisible({ mode: true, itemCount: 99, availableWidth: 10 })).toBe(true);
    expect(taskbarLabelsVisible({ mode: 'never', itemCount: 1, availableWidth: 9999 })).toBe(false);
  });
});

describe('settings and profile data', () => {
  test('defaults reproduce stock', () => {
    expect(SETTING_DEFAULTS['general.pinnedDockShowRecents']).toBe(false);
    expect(SETTING_DEFAULTS['general.pinnedDockRecentsCount']).toBe(3);
    expect(SETTING_DEFAULTS['general.pinnedDockSeparator']).toBe('before-settings');
    expect(SETTING_DEFAULTS['general.activityBarLabels']).toBe('never');
  });
  test('macOS ships recents, Windows ships when-full labels, as data', () => {
    const macos = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/macos/profiles/layout.yaml', 'utf8'),
    );
    expect(macos.settings['general.pinnedDockShowRecents']).toBe(true);
    expect(macos.settings['general.pinnedDockSeparator']).toBe('both');
    const windows = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/windows/profiles/layout.yaml', 'utf8'),
    );
    expect(windows.settings['general.activityBarLabels']).toBe('when-full');
  });
});
