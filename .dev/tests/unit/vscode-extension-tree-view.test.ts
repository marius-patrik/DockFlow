import { describe, expect, test } from 'bun:test';
import {
  normalizeTreeItems,
  normalizeTreeViewOptions,
  planExtensionTreeView,
} from '@/lib/vscode-extension-tree-view';

const NODES = [
  {
    id: 'src',
    label: { label: 'src', highlights: [[0, 1]] },
    collapsibleState: 2,
    contextValue: 'folder',
    checkboxState: 0,
    children: [
      {
        id: 'src/app.ts',
        label: 'app.ts',
        description: true,
        resourceUri: { scheme: 'file', path: '/w/src/app.ts' },
        command: { command: 'ext.open', title: 'Open', arguments: ['src/app.ts'] },
        checkboxState: { state: 'checked', tooltip: 'include' },
      },
      { id: 'src/util.ts', label: 'util.ts', checkboxState: 'unchecked' },
    ],
  },
  {
    id: 'docs',
    label: 'docs',
    collapsibleState: 'collapsed',
    children: [{ id: 'docs/readme', label: 'README.md' }],
  },
  { id: 'lazy', label: 'lazy', collapsibleState: 'collapsed' },
];

describe('vscode extension tree view', () => {
  test('normalise: label highlights, uri, command, checkbox, lazy node', () => {
    const { roots, refusals } = normalizeTreeItems(NODES);
    expect(refusals).toEqual([]);
    expect(roots[0]?.highlights).toEqual([[0, 1]]);
    expect(roots[0]?.children[0]?.resourceUri).toBe('file:/w/src/app.ts');
    expect(roots[0]?.children[0]?.description).toBe('file:/w/src/app.ts');
    expect(roots[0]?.children[0]?.command).toEqual({
      id: 'ext.open',
      title: 'Open',
      argumentsCount: 1,
    });
    expect(roots[0]?.children[0]?.checkboxTooltip).toBe('include');
    expect(roots[2]?.lazyChildren).toBe(true);
    expect(roots[2]?.children).toEqual([]);
  });

  test('normalise refusals by name; siblings kept, first duplicate kept', () => {
    const { roots, refusals } = normalizeTreeItems([
      { id: 'a', label: 'A' },
      { id: 'a', label: 'A again' },
      { label: ' ' },
      { id: '', label: 'B' },
      { id: 'c', label: { label: 'C', highlights: [[0, 9]] } },
      { id: 'd', label: 'D', collapsibleState: 7 },
      { id: 'e', label: 'E', checkboxState: 'maybe' },
      { id: 'f', label: 'F', command: { title: 'no id' } },
      { id: 'g', label: 'G', children: 'nope' },
      'not-an-object',
      { id: 'h', label: 'H', collapsibleState: 'none', children: [{ id: 'h/1', label: 'H1' }] },
    ]);
    expect(roots.map((r) => r.id)).toEqual(['a', 'h']);
    expect(roots[1]?.collapsibleState).toBe('collapsed');
    expect(refusals.map((r) => r.code)).toEqual([
      'duplicate-id',
      'invalid-label',
      'invalid-id',
      'invalid-highlights',
      'invalid-collapsible-state',
      'invalid-checkbox-state',
      'invalid-command',
      'invalid-payload',
      'invalid-payload',
      'children-on-leaf',
    ]);
  });

  test('options: defaults, invalid types and badge refused, rest kept', () => {
    const { options, refusals } = normalizeTreeViewOptions({
      canSelectMany: true,
      showCollapseAll: 'yes',
      title: 'Explorer',
      badge: { value: -1 },
    });
    expect(options.canSelectMany).toBe(true);
    expect(options.showCollapseAll).toBe(false);
    expect(options.title).toBe('Explorer');
    expect(options.badge).toBeUndefined();
    expect(refusals.map((r) => r.code)).toEqual(['invalid-option', 'invalid-badge']);
  });

  test('initial rows honour expanded state; counts and checked projection', () => {
    const surface = planExtensionTreeView({ viewId: 'ext.tree', nodes: NODES });
    expect(surface.rows.map((r) => r.id)).toEqual([
      'src',
      'src/app.ts',
      'src/util.ts',
      'docs',
      'lazy',
    ]);
    expect(surface.rows.map((r) => r.depth)).toEqual([0, 1, 1, 0, 0]);
    expect(surface.checkedIds).toEqual(['src/app.ts']);
    expect(surface.counts).toEqual({
      total: 6,
      roots: 3,
      visibleRows: 5,
      expanded: 1,
      selected: 0,
      checked: 1,
      maxDepth: 2,
    });
    expect(surface.refusals).toEqual([]);
  });
});

describe('vscode extension tree view operations', () => {
  test('expand/collapse/toggle, leaf and unknown refusals, collapseAll gate', () => {
    const surface = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      operations: [
        { type: 'expand', id: 'docs' },
        { type: 'toggle', id: 'src' },
        { type: 'expand', id: 'docs/readme' },
        { type: 'expand', id: 'nope' },
        { type: 'collapseAll' },
      ],
    });
    expect(surface.rows.map((r) => r.id)).toEqual(['src', 'docs', 'docs/readme', 'lazy']);
    expect(surface.events).toEqual([
      { type: 'expanded', id: 'docs' },
      { type: 'collapsed', id: 'src' },
    ]);
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'not-collapsible',
      'unknown-item',
      'collapse-all-not-shown',
    ]);

    const collapsed = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      options: { showCollapseAll: true },
      operations: [{ type: 'expandAll' }, { type: 'collapseAll' }],
    });
    expect(collapsed.rows.map((r) => r.id)).toEqual(['src', 'docs', 'lazy']);
    expect(collapsed.expandedIds).toEqual([]);
  });

  test('selection: single keeps first with refusal, canSelectMany toggles', () => {
    const single = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      operations: [{ type: 'select', ids: ['src', 'docs', 'ghost'] }],
    });
    expect(single.selectionIds).toEqual(['src']);
    expect(single.refusals.map((r) => r.code)).toEqual([
      'unknown-item',
      'multi-select-not-allowed',
    ]);

    const many = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      options: { canSelectMany: true },
      operations: [
        { type: 'select', ids: ['docs', 'src'] },
        { type: 'toggleSelect', id: 'lazy' },
        { type: 'toggleSelect', id: 'src' },
      ],
    });
    // Selection is reported in tree order, not click order.
    expect(many.selectionIds).toEqual(['docs', 'lazy']);
    expect(many.events.filter((e) => e.type === 'selectionChanged')).toHaveLength(3);
  });

  test('checkbox cascade down and parent recompute; manual mode does not cascade', () => {
    const cascaded = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      operations: [{ type: 'setCheckbox', id: 'src/util.ts', checked: true }],
    });
    expect(cascaded.checkedIds).toEqual(['src', 'src/app.ts', 'src/util.ts']);
    expect(cascaded.events).toEqual([{ type: 'checkboxChanged', ids: ['src', 'src/util.ts'] }]);

    const unchecked = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      operations: [
        { type: 'setCheckbox', id: 'src', checked: true },
        { type: 'setCheckbox', id: 'src', checked: false },
        { type: 'setCheckbox', id: 'docs', checked: true },
      ],
    });
    expect(unchecked.checkedIds).toEqual([]);
    expect(unchecked.refusals.map((r) => r.code)).toEqual(['no-checkbox']);

    const manual = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      options: { manageCheckboxStateManually: true },
      operations: [{ type: 'setCheckbox', id: 'src', checked: true }],
    });
    expect(manual.checkedIds).toEqual(['src', 'src/app.ts']);
  });

  test('reveal expands ancestors, selects and focuses; expand:false refuses hidden', () => {
    const revealed = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      operations: [{ type: 'reveal', id: 'docs/readme', focus: true }],
    });
    expect(revealed.expandedIds).toEqual(['src', 'docs']);
    expect(revealed.selectionIds).toEqual(['docs/readme']);
    expect(revealed.focusedId).toBe('docs/readme');

    const hidden = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      operations: [{ type: 'reveal', id: 'docs/readme', expand: false }],
    });
    expect(hidden.selectionIds).toEqual([]);
    expect(hidden.refusals.map((r) => r.code)).toEqual(['reveal-still-hidden']);
  });

  test('activate resolves command and selects; hidden item refused', () => {
    const surface = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      operations: [
        { type: 'activate', id: 'src/app.ts' },
        { type: 'activate', id: 'docs/readme' },
      ],
    });
    expect(surface.events).toContainEqual({
      type: 'activated',
      id: 'src/app.ts',
      commandId: 'ext.open',
    });
    expect(surface.selectionIds).toEqual(['src/app.ts']);
    expect(surface.focusedId).toBe('src/app.ts');
    expect(surface.refusals.map((r) => r.code)).toEqual(['item-not-visible']);
  });

  test('focus movement clamps at ends; invalid delta refused', () => {
    const surface = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      operations: [
        { type: 'moveFocus', delta: 1 },
        { type: 'moveFocus', delta: 2 },
        { type: 'moveFocus', delta: 99 },
        { type: 'focusFirst' },
        { type: 'moveFocus', delta: 0 },
      ],
    });
    expect(surface.focusedId).toBe('src');
    expect(surface.events.filter((e) => e.type === 'focused').map((e) => e.id)).toEqual([
      'src',
      'src/util.ts',
      'lazy',
      'src',
    ]);
    expect(surface.refusals.map((r) => r.code)).toEqual(['invalid-move']);
  });

  test('title/message/badge/visibility operations', () => {
    const surface = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      options: { title: 'Old', badge: { value: 3, tooltip: 'pending' } },
      operations: [
        { type: 'setTitle', title: 'New' },
        { type: 'setMessage', message: 'Nothing here yet' },
        { type: 'setBadge', badge: { value: 1.5 } },
        { type: 'setVisible', visible: false },
        { type: 'setVisible', visible: false },
      ],
    });
    expect(surface.options.title).toBe('New');
    expect(surface.options.message).toBe('Nothing here yet');
    expect(surface.options.badge).toEqual({ value: 3, tooltip: 'pending' });
    expect(surface.visible).toBe(false);
    expect(surface.events).toEqual([{ type: 'visibilityChanged', visible: false }]);
    expect(surface.refusals.map((r) => r.code)).toEqual(['invalid-badge']);
  });

  test('refresh preserves surviving expanded/selected/checked, drops vanished', () => {
    const surface = planExtensionTreeView({
      viewId: 'ext.tree',
      nodes: NODES,
      options: { canSelectMany: true },
      operations: [
        { type: 'expand', id: 'docs' },
        { type: 'select', ids: ['docs/readme', 'src/app.ts'] },
        {
          type: 'refresh',
          nodes: [
            {
              id: 'docs',
              label: 'docs',
              collapsibleState: 'collapsed',
              children: [{ id: 'docs/readme', label: 'README.md' }],
            },
            { id: 'new', label: 'new', collapsibleState: 'expanded', checkboxState: 'checked' },
          ],
        },
      ],
    });
    expect(surface.expandedIds).toEqual(['docs', 'new']);
    expect(surface.selectionIds).toEqual(['docs/readme']);
    expect(surface.checkedIds).toEqual(['new']);
    expect(surface.events.at(-1)).toEqual({
      type: 'refreshed',
      keptIds: ['docs', 'docs/readme'],
      droppedIds: ['src', 'src/app.ts', 'src/util.ts', 'lazy'],
    });
  });

  test('invalid viewId refused by name, surface still projected', () => {
    const surface = planExtensionTreeView({ viewId: '  ', nodes: NODES });
    expect(surface.viewId).toBe('');
    expect(surface.refusals.map((r) => r.code)).toEqual(['invalid-view-id']);
    expect(surface.counts.total).toBe(6);
  });

  test('property: rows are preorder, depth follows parent, state subsets of ids', () => {
    // Seeded RNG, replayable.
    let seed = 49;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let trial = 0; trial < 40; trial++) {
      const nodes: unknown[] = [];
      for (let root = 0; root < 4; root++) {
        const children: unknown[] = [];
        for (let child = 0; child < 4; child++) {
          children.push({
            id: `r${root}/c${child}`,
            label: `c${child}`,
            checkboxState: rand() > 0.5 ? 'checked' : 'unchecked',
          });
        }
        nodes.push({
          id: `r${root}`,
          label: `r${root}`,
          collapsibleState: rand() > 0.5 ? 'expanded' : 'collapsed',
          children,
        });
      }
      const surface = planExtensionTreeView({
        viewId: 'ext.tree',
        nodes,
        options: { canSelectMany: true, showCollapseAll: true },
        operations: [
          { type: 'expandAll' },
          { type: 'select', ids: ['r1/c2', 'r3'] },
          { type: 'collapse', id: 'r2' },
        ],
      });
      const rowIds = surface.rows.map((r) => r.id);
      // Preorder: every visible child directly follows its subtree start.
      for (const row of surface.rows) {
        if (row.parentId !== null) {
          expect(rowIds.indexOf(row.parentId)).toBeLessThan(rowIds.indexOf(row.id));
          const parent = surface.rows.find((r) => r.id === row.parentId);
          expect(row.depth).toBe((parent?.depth ?? -1) + 1);
        }
      }
      for (const id of [...surface.selectionIds, ...surface.checkedIds, ...surface.expandedIds]) {
        expect(surface.itemIds).toContain(id);
      }
      expect(surface.counts.visibleRows).toBe(surface.rows.length);
    }
  });
});
