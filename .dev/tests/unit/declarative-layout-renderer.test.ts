import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { LayoutNodeView } from '../../../packages/client/src/components/declarative-layout/LayoutNodeView';
import { addLayoutElement } from '../../../packages/client/src/lib/declarative-layout/add-layout-element';
import { layoutContainerIds } from '../../../packages/client/src/lib/declarative-layout/layout-container-ids';
import { layoutElementCatalogue } from '../../../packages/client/src/lib/declarative-layout/layout-element-catalogue';
import { layoutNodeId } from '../../../packages/client/src/lib/declarative-layout/layout-node-id';
import { layoutNodeStyle } from '../../../packages/client/src/lib/declarative-layout/layout-node-style';
import { moveLayoutNode } from '../../../packages/client/src/lib/declarative-layout/move-layout-node';
import { panelElementId } from '../../../packages/client/src/lib/declarative-layout/panel-element-id';
import { panelIdFromElementId } from '../../../packages/client/src/lib/declarative-layout/panel-id-from-element-id';
import { parseLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/parse-layout-document';
import { removeLayoutNode } from '../../../packages/client/src/lib/declarative-layout/remove-layout-node';
import { resolveLayoutProps } from '../../../packages/client/src/lib/declarative-layout/resolve-layout-props';
import { restoreLayoutNode } from '../../../packages/client/src/lib/declarative-layout/restore-layout-node';
import { setLayoutElementProps } from '../../../packages/client/src/lib/declarative-layout/set-layout-element-props';
import type { LayoutDocument } from '../../../packages/client/src/lib/declarative-layout/types';
import { wholeShellLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/whole-shell-layout-document';
import { defaultShellLayout } from '../../../packages/client/src/lib/shell-layout';

function fixture(): LayoutDocument {
  return parseLayoutDocument({
    kind: 'layout',
    version: 1,
    root: {
      container: 'column',
      id: 'root',
      gap: '12px',
      children: [
        { element: 'omnibar', id: 'omni', props: { density: '$setting:appearance.density' } },
        {
          split: 'horizontal',
          id: 'main-split',
          panes: [
            { node: { element: 'panel:terminal', id: 'term' }, size: { basis: '320px' } },
            { node: { windowArea: true, id: 'window-area' } },
          ],
        },
        { element: 'status-clock', id: 'clock', when: 'clockVisible' },
      ],
    },
  });
}

describe('declarative layout renderer (row 41)', () => {
  test('bindings resolve from settings/context, literals pass through', () => {
    expect(
      resolveLayoutProps(
        {
          density: '$setting:appearance.density',
          panel: '$context:activePanel',
          missing: '$setting:nope.key',
          nested: { list: ['$context:width', 3, 'plain'] },
        },
        {
          settings: { 'appearance.density': 'compact' },
          context: { activePanel: 'files', width: 900 },
        },
      ),
    ).toEqual({
      density: 'compact',
      panel: 'files',
      missing: null,
      nested: { list: [900, 3, 'plain'] },
    });
  });

  test('node ids are explicit or deterministically path-derived', () => {
    const doc = fixture();
    expect(layoutNodeId(doc.root, '$.root')).toBe('root');
    expect(layoutNodeId({ element: 'omnibar' }, '$.root.children[0]')).toBe(
      'omnibar@$.root.children[0]',
    );
    expect(layoutNodeId({ container: 'row', children: [] }, '$.root')).toBe('row@$.root');
  });

  test('style comes from the document: gap, align, size, element style', () => {
    expect(
      layoutNodeStyle({ container: 'row', children: [], gap: '4px', align: 'center' }),
    ).toMatchObject({ display: 'flex', flexDirection: 'row', gap: '4px', alignItems: 'center' });
    expect(layoutNodeStyle({ container: 'column', children: [] }).gap).toBe(
      'var(--shell-spacing, 0px)',
    );
    expect(
      layoutNodeStyle({
        element: 'omnibar',
        size: { basis: '38%', grow: 1, min: '120px' },
        style: { padding: 6, radius: 8, opacity: 0.9 },
      }),
    ).toMatchObject({
      flexBasis: '38%',
      flexGrow: 1,
      minWidth: '120px',
      padding: '6px',
      borderRadius: '8px',
      opacity: 0.9,
    });
  });

  test('renders containers, splits, elements and the window area from data', () => {
    const html = renderToString(
      createElement(LayoutNodeView, {
        node: fixture().root,
        knownElements: new Set(['omnibar', 'panel:terminal', 'status-clock']),
        bindings: {
          settings: { 'appearance.density': 'compact' },
          context: { clockVisible: true },
        },
        renderElement: (node, props) =>
          createElement('span', null, `${node.element}:${String(props.density ?? 'set')}`),
        renderWindowArea: () => createElement('span', null, 'tabs-here'),
      }),
    );
    expect(html).toContain('omnibar:compact');
    expect(html).toContain('panel:terminal:set');
    expect(html).toContain('tabs-here');
    expect(html).toContain('status-clock:set');
    expect(html).toContain('data-layout-node="main-split"');
    expect(html).toContain('320px');
  });

  test('when-clause gates a node; edit mode labels unknown elements', () => {
    const doc = parseLayoutDocument({
      kind: 'layout',
      version: 1,
      root: {
        container: 'row',
        id: 'root',
        children: [
          { element: 'omnibar', id: 'omni', when: 'sidebarVisible' },
          { element: 'future-widget', id: 'future' },
        ],
      },
    });
    const render = (editMode: boolean) =>
      renderToString(
        createElement(LayoutNodeView, {
          node: doc.root,
          editMode,
          knownElements: new Set(['omnibar']),
          bindings: { context: { sidebarVisible: false } },
          renderElement: (node) => createElement('span', null, node.element),
        }),
      );
    const normal = render(false);
    expect(normal).toContain('data-layout-node="root"');
    const edit = render(true);
    expect(edit).toContain('data-layout-unknown-element="future-widget"');
    expect(edit).toContain('data-layout-node-select="future"');
  });
});

describe('declarative layout edit mode (row 43)', () => {
  test('catalogue carries chrome, areas and every panel as panel:<id>', () => {
    const catalogue = layoutElementCatalogue(['files', 'terminal'], (id) => `Panel ${id}`);
    const ids = catalogue.map((entry) => entry.elementId);
    expect(ids).toContain('omnibar');
    expect(ids).toContain('secondary-sidebar-area');
    expect(ids).toContain('panel:files');
    expect(catalogue.find((entry) => entry.elementId === 'panel:terminal')).toEqual({
      elementId: 'panel:terminal',
      label: 'Panel terminal',
      category: 'panel',
    });
    expect(panelElementId('agent')).toBe('panel:agent');
    expect(panelIdFromElementId('panel:agent')).toBe('agent');
    expect(panelIdFromElementId('omnibar')).toBeNull();
  });

  test('add, move, remove, restore and props edits are pure and exact', () => {
    const doc = fixture();
    const added = addLayoutElement(doc, 'root', 'panel:agent', 1);
    const root = added.root;
    if (!('children' in root)) throw new Error('root container');
    expect(root.children.map((child) => child.id)).toEqual([
      'omni',
      expect.stringContaining('panel:agent-'),
      'main-split',
      'clock',
    ]);
    // Original document untouched.
    const original = doc.root;
    if (!('children' in original)) throw new Error('root container');
    expect(original.children).toHaveLength(3);

    const moved = moveLayoutNode(added, 'clock', 'root', 0);
    const movedRoot = moved.root;
    if (!('children' in movedRoot)) throw new Error('root container');
    expect(movedRoot.children[0]?.id).toBe('clock');

    const removed = removeLayoutNode(moved, 'omni');
    expect(removed.detached?.map((node) => node.id)).toEqual(['omni']);
    const restored = restoreLayoutNode(removed, 'omni', 'root', 0);
    const restoredRoot = restored.root;
    if (!('children' in restoredRoot)) throw new Error('root container');
    expect(restoredRoot.children[0]?.id).toBe('omni');
    expect(restored.detached).toBeUndefined();

    const propped = setLayoutElementProps(restored, 'omni', { wide: true });
    const proppedRoot = propped.root;
    if (!('children' in proppedRoot)) throw new Error('root container');
    const omni = proppedRoot.children[0];
    if (!omni || !('element' in omni)) throw new Error('element node');
    expect(omni.props).toEqual({ density: '$setting:appearance.density', wide: true });
    // Every edit round-trips through the parser.
    expect(parseLayoutDocument(JSON.parse(JSON.stringify(propped)))).toEqual(propped);
  });

  test('edit operations fail closed with the offending id', () => {
    const doc = fixture();
    expect(() => addLayoutElement(doc, 'nope', 'omnibar')).toThrow('"nope"');
    expect(() => moveLayoutNode(doc, 'root', 'root')).toThrow('root cannot move');
    expect(() => moveLayoutNode(doc, 'main-split', 'main-split')).toThrow('own subtree');
    expect(() => removeLayoutNode(doc, 'ghost')).toThrow('"ghost"');
    expect(layoutContainerIds(doc)).toEqual(['root']);
  });

  test('whole-shell seed exposes editable containers incl. overlay', () => {
    const doc = wholeShellLayoutDocument(defaultShellLayout(), {});
    expect(layoutContainerIds(doc)).toContain('overlay-layer');
    const edited = addLayoutElement(doc, 'overlay-layer', 'panel:agent');
    expect(JSON.stringify(edited)).toContain('panel:agent');
  });
});
