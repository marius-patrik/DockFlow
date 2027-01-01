import { describe, expect, test } from 'bun:test';
import { wholeShellLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/whole-shell-layout-document';
import { buildLaunchpad } from '../../../packages/client/src/lib/launchpad/build-launchpad';
import {
  addShellBar,
  defaultShellLayout,
  isElementAllowedInBar,
  parseShellLayout,
  removeShellBar,
  resolveShellBars,
  SHELL_BARS,
  SHELL_ELEMENT_MAP,
  SHELL_REGION_VISIBILITY_KEYS,
  SHELL_REGIONS,
  withShellBarLabel,
  withShellBarOrder,
  withShellBarPlacement,
} from '../../../packages/client/src/lib/shell-layout';

const ids = (list: { elementId: string }[] | undefined) =>
  (list ?? []).flatMap((i) => (i ? [i.elementId] : []));
const mustParse = (raw: unknown) => {
  const parsed = parseShellLayout(raw);
  if (!parsed) throw new Error('expected layout to parse');
  return parsed;
};

describe('generic shell bar container (#1897)', () => {
  test('one canonical definition derives regions, visibility keys, order', () => {
    expect(SHELL_REGIONS.map((r) => r.id)).toEqual(SHELL_BARS.map((b) => b.id));
    expect(SHELL_BARS.map((b) => b.id)).toEqual([
      'titlebar',
      'toolbar',
      'statusbar',
      'sidebar',
      'activitybar',
    ]);
    for (const bar of SHELL_BARS)
      if (bar.visibilityKey) expect(SHELL_REGION_VISIBILITY_KEYS[bar.id]).toBe(bar.visibilityKey);
    const top = SHELL_BARS.filter((b) => b.placement === 'top').sort((a, b) => a.order - b.order);
    expect(top.map((b) => b.id)).toEqual(['titlebar', 'toolbar']);
    expect(SHELL_ELEMENT_MAP.get('toolbar-actions')?.allowedRegions).toEqual([
      'titlebar',
      'toolbar',
      'statusbar',
      'sidebar',
      'activitybar',
    ]);
  });

  test('saved v9 layout keeps items, gains builtin bars, version 11', () => {
    const parsed = mustParse({
      version: 9,
      regions: {
        titlebar: [{ instanceId: 'toolbar-actions@titlebar', elementId: 'toolbar-actions' }],
        statusbar: [],
        sidebar: [],
      },
    });
    expect(parsed?.version).toBe(11);
    expect(ids(parsed?.regions.titlebar)).toEqual(['toolbar-actions']);
    expect(parsed?.regions.toolbar).toEqual([]);
    expect(parsed?.regions.activitybar).toEqual([]);
    expect(resolveShellBars(parsed).map((b) => b.id)).toEqual([
      'titlebar',
      'toolbar',
      'statusbar',
      'sidebar',
      'activitybar',
    ]);
  });

  test('clipboard removal persists on versioned layouts (#1898)', () => {
    const parsed = mustParse({
      version: 11,
      regions: { titlebar: [], toolbar: [], statusbar: [], sidebar: [], activitybar: [] },
    });
    const placed = Object.values(parsed.regions)
      .flat()
      .flatMap((i) => (i ? [i.elementId] : []));
    expect(placed).toEqual([]);
    expect(SHELL_ELEMENT_MAP.get('clipboard-button')?.label).toBe('Clipboard');
    // Pre-v1 layouts still get the one-time append.
    const legacy = parseShellLayout({ regions: { titlebar: [], statusbar: [], sidebar: [] } });
    expect(ids(legacy?.regions.statusbar)).toEqual([
      'clipboard-button',
      'secondary-panel-toggle',
      'secondary-sidebar-toggle',
      'setup-status',
      'sync-status',
      'layout-controls',
    ]);
  });

  test('default layout: toolbar bar holds global toolbar, activity bar empty', () => {
    const config = defaultShellLayout();
    expect(ids(config.regions.toolbar)).toEqual(['toolbar-actions']);
    expect(config.regions.activitybar).toEqual([]);
    expect(resolveShellBars(config).map((b) => `${b.id}:${b.placement}`)).toEqual([
      'titlebar:top',
      'toolbar:top',
      'statusbar:bottom',
      'sidebar:side',
      'activitybar:side',
    ]);
  });

  test('user adds bars anywhere, any number; items persist through parse', () => {
    let config = defaultShellLayout();
    config = addShellBar(config, 'top');
    config = addShellBar(config, 'left');
    config = addShellBar(config, 'bottom');
    expect(resolveShellBars(config).map((b) => b.id)).toEqual([
      'titlebar',
      'toolbar',
      'statusbar',
      'sidebar',
      'activitybar',
      'bar-1',
      'bar-2',
      'bar-3',
    ]);
    const withItems = {
      ...config,
      regions: {
        ...config.regions,
        'bar-1': [{ instanceId: 'clock@bar-1', elementId: 'clock' }],
        'bar-2': [{ instanceId: 'separator@bar-2', elementId: 'separator' }],
      },
    };
    const parsed = mustParse(JSON.parse(JSON.stringify(withItems)));
    expect(ids(parsed?.regions['bar-1'])).toEqual(['clock']);
    expect(ids(parsed?.regions['bar-2'])).toEqual(['separator']);
    expect(resolveShellBars(parsed).filter((b) => b.id.startsWith('bar-'))).toEqual([
      { id: 'bar-1', label: 'Bar 1', placement: 'top', order: 2 },
      { id: 'bar-2', label: 'Bar 2', placement: 'left', order: 0 },
      { id: 'bar-3', label: 'Bar 3', placement: 'bottom', order: 1 },
    ]);
  });

  test('element allowance follows bar orientation for user bars', () => {
    const config = addShellBar(addShellBar(defaultShellLayout(), 'right'), 'top');
    const bars = resolveShellBars(config);
    const vertical = bars.find((b) => b.id === 'bar-1') ?? bars[0];
    const horizontal = bars.find((b) => b.id === 'bar-2') ?? bars[0];
    if (!vertical || !horizontal) throw new Error('expected user bars');
    expect(isElementAllowedInBar('file-tree', vertical)).toBe(true);
    expect(isElementAllowedInBar('file-tree', horizontal)).toBe(false);
    expect(isElementAllowedInBar('menubar', horizontal)).toBe(true);
    expect(isElementAllowedInBar('menubar', vertical)).toBe(false);
    expect(isElementAllowedInBar('clock', vertical)).toBe(true);
    expect(isElementAllowedInBar('clock', horizontal)).toBe(true);
    // A horizontal-only element persisted into a vertical user bar drops.
    const parsed = parseShellLayout({
      ...config,
      regions: {
        ...config.regions,
        'bar-1': [{ instanceId: 'menubar@bar-1', elementId: 'menubar' }],
      },
    });
    expect(parsed?.regions['bar-1']).toEqual([]);
  });

  test('removing a user bar drops it and its items; builtin bars stay', () => {
    let config = addShellBar(defaultShellLayout(), 'top');
    config = {
      ...config,
      regions: {
        ...config.regions,
        'bar-1': [
          {
            instanceId: 'clock@bar-1',
            elementId: 'clock',
            flexGrow: 0,
            flexShrink: 1,
            flexBasis: 'auto',
            align: 'auto' as const,
          },
        ],
      },
    };
    const removed = removeShellBar(config, 'bar-1');
    expect(resolveShellBars(removed).map((b) => b.id)).toEqual([
      'titlebar',
      'toolbar',
      'statusbar',
      'sidebar',
      'activitybar',
    ]);
    expect(removed.regions['bar-1']).toBeUndefined();
    expect(removeShellBar(config, 'titlebar')).toBe(config);
  });

  test('activity bar is a movable bar instance; titlebar placement is canonical', () => {
    const config = defaultShellLayout();
    const moved = withShellBarPlacement(config, 'activitybar', 'right');
    expect(resolveShellBars(moved).find((b) => b.id === 'activitybar')).toEqual({
      id: 'activitybar',
      label: 'Activity bar',
      placement: 'right',
      order: 0,
    });
    expect(withShellBarPlacement(config, 'titlebar', 'bottom')).toBe(config);
    const parsed = mustParse(JSON.parse(JSON.stringify(moved)));
    expect(resolveShellBars(parsed).find((b) => b.id === 'activitybar')?.placement).toBe('right');
  });

  test('bars reorder within their placement and user bars rename', () => {
    let config = addShellBar(addShellBar(defaultShellLayout(), 'top'), 'top');
    // Top stack: titlebar, toolbar, bar-1, bar-2. Move bar-2 earlier twice.
    config = withShellBarOrder(config, 'bar-2', -1);
    config = withShellBarOrder(config, 'bar-2', -1);
    const top = resolveShellBars(config)
      .filter((bar) => bar.placement === 'top')
      .sort((a, b) => a.order - b.order);
    expect(top.map((bar) => `${bar.id}:${bar.order}`)).toEqual([
      'titlebar:0',
      'bar-2:1',
      'toolbar:2',
      'bar-1:3',
    ]);
    // At the stack edge the swap is a no-op.
    expect(withShellBarOrder(config, 'titlebar', -1)).toBe(config);
    const renamed = withShellBarLabel(config, 'bar-1', '  My tools  ');
    expect(resolveShellBars(renamed).find((bar) => bar.id === 'bar-1')?.label).toBe('My tools');
    expect(withShellBarLabel(config, 'titlebar', 'Nope')).toBe(config);
    const parsed = mustParse(JSON.parse(JSON.stringify(renamed)));
    expect(resolveShellBars(parsed).find((bar) => bar.id === 'bar-1')?.label).toBe('My tools');
  });

  test('moving a bar drops items its new orientation cannot host, live', () => {
    let config = addShellBar(defaultShellLayout(), 'top');
    config = {
      ...config,
      regions: {
        ...config.regions,
        'bar-1': [
          { instanceId: 'menubar@bar-1', elementId: 'menubar' },
          { instanceId: 'clock@bar-1', elementId: 'clock' },
        ],
      },
    };
    const moved = withShellBarPlacement(config, 'bar-1', 'left');
    expect(ids(moved.regions['bar-1'])).toEqual(['clock']);
    // Live config and re-parsed config agree exactly.
    expect(ids(mustParse(JSON.parse(JSON.stringify(moved))).regions['bar-1'])).toEqual(['clock']);
  });

  test('whole-shell tree keeps empty and hidden bars as edit drop targets', () => {
    let config = addShellBar(defaultShellLayout(), 'right');
    config = { ...config, hiddenRegions: ['toolbar', 'bar-1'] };
    const text = JSON.stringify(wholeShellLayoutDocument(config));
    // Empty activity bar, hidden toolbar bar and hidden empty user
    // bar all stay in the tree; their surfaces hide outside edit mode.
    expect(text).toContain('"id":"activitybar"');
    expect(text).toContain('"id":"toolbar"');
    expect(text).toContain('"id":"bar-1"');
    const doc = wholeShellLayoutDocument(config);
    expect((doc.detached ?? []).map((node) => node.id)).toEqual([]);
  });

  test('whole-shell tree carries user and activity bars by placement', () => {
    let config = addShellBar(defaultShellLayout(), 'top');
    config = {
      ...config,
      regions: {
        ...config.regions,
        'bar-1': [
          {
            instanceId: 'clock@bar-1',
            elementId: 'clock',
            flexGrow: 0,
            flexShrink: 1,
            flexBasis: 'auto',
            align: 'auto' as const,
          },
        ],
        activitybar: [
          {
            instanceId: 'settings-button@activitybar',
            elementId: 'settings-button',
            flexGrow: 0,
            flexShrink: 1,
            flexBasis: 'auto',
            align: 'auto' as const,
          },
        ],
      },
    };
    const doc = wholeShellLayoutDocument(config, { sidebarPosition: 'right' });
    const text = JSON.stringify(doc);
    expect(text).toContain('"id":"bar-1"');
    expect(text).toContain('"id":"activitybar"');
    expect(text).toContain('"element":"clock"');
    expect(text).toContain('"element":"settings-button"');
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
