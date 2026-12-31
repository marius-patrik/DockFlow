import { describe, expect, test } from 'bun:test';
import { buildLaunchpad } from '../../../packages/client/src/lib/launchpad/build-launchpad';
import {
  defaultShellLayout,
  parseShellLayout,
  SHELL_BARS,
  SHELL_ELEMENT_MAP,
  SHELL_REGION_VISIBILITY_KEYS,
  SHELL_REGIONS,
} from '../../../packages/client/src/lib/shell-layout';

describe('generic shell bar container (#1897)', () => {
  test('one canonical definition derives regions, visibility keys, order', () => {
    expect(SHELL_REGIONS.map((r) => r.id)).toEqual(SHELL_BARS.map((b) => b.id));
    for (const bar of SHELL_BARS)
      expect(SHELL_REGION_VISIBILITY_KEYS[bar.id]).toBe(bar.visibilityKey);
    const top = SHELL_BARS.filter((b) => b.placement === 'top').sort((a, b) => a.order - b.order);
    expect(top.map((b) => b.id)).toEqual(['titlebar', 'toolbar']);
    // Every element can be placed in the toolbar bar (addable anywhere).
    expect(SHELL_ELEMENT_MAP.get('toolbar-actions')?.allowedRegions).toContain('toolbar');
    expect(SHELL_ELEMENT_MAP.get('menubar')?.allowedRegions).toContain('toolbar');
  });

  test('saved v9 layout keeps items, gains empty toolbar bar, version 10', () => {
    const parsed = parseShellLayout({
      version: 9,
      regions: {
        titlebar: [{ instanceId: 'toolbar-actions@titlebar', elementId: 'toolbar-actions' }],
        statusbar: [],
        sidebar: [],
      },
    });
    expect(parsed?.version).toBe(10);
    expect(parsed?.regions.titlebar.map((i) => i.elementId)).toEqual(['toolbar-actions']);
    expect(parsed?.regions.toolbar).toEqual([]);
  });

  test('clipboard removal persists on versioned layouts (#1898)', () => {
    const parsed = parseShellLayout({
      version: 10,
      regions: { titlebar: [], toolbar: [], statusbar: [], sidebar: [] },
    });
    const placed = Object.values(parsed!.regions)
      .flat()
      .map((i) => i.elementId);
    expect(placed).not.toContain('clipboard-button');
    expect(SHELL_ELEMENT_MAP.get('clipboard-button')?.label).toBe('Clipboard');
    // Pre-v1 layouts still get the one-time append.
    const legacy = parseShellLayout({ regions: { titlebar: [], statusbar: [], sidebar: [] } });
    expect(legacy?.regions.statusbar.map((i) => i.elementId)).toContain('clipboard-button');
  });

  test('default layout: toolbar bar holds global toolbar', () => {
    expect(defaultShellLayout().regions.toolbar.map((i) => i.elementId)).toEqual([
      'toolbar-actions',
    ]);
  });
});

describe('single RECENT section (#1898)', () => {
  test('files and conversations merge into one capped list', () => {
    const launchpad = buildLaunchpad({
      recentFiles: ['a.ts', 'b.ts', 'c.ts', 'd.ts'],
      conversations: [
        { id: 1, title: 'One', kind: 'agent', updatedAt: '2026-12-30T00:00:00Z' },
        { id: 2, title: 'Two', kind: 'agent', updatedAt: '2026-12-31T00:00:00Z' },
      ],
      pinnedPanels: [],
      validPanelIds: [],
    });
    expect(launchpad.recent).toHaveLength(6);
    expect(launchpad.recent[0]).toEqual({ kind: 'file', path: 'a.ts' });
    expect(launchpad.recent[1]?.kind).toBe('conversation');
    expect(launchpad.returning).toBe(true);
  });
});
